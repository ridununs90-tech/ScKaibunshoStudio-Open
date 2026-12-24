"""One clock for dialogue, pauses, typewriter ticks, lip cues and MP4."""
import math
import re
import subprocess
from functools import lru_cache

import numpy as np
import soundfile as sf

from paths import FFMPEG
from library import sound

RATE = 48000


def safe_id(value):
    if not re.fullmatch(r"[\w-]{1,100}", value):
        raise ValueError("素材编号无效")
    return value


@lru_cache(maxsize=6)
def effect(name, seconds=60, offset=0):
    if not FFMPEG:
        raise ValueError("未找到 FFmpeg。请将 FFmpeg 加入 PATH，或设置 SC_FFMPEG。")
    path = sound(name)
    samples = subprocess.check_output([str(FFMPEG), "-v", "error", "-protocol_whitelist", "file,pipe",
        "-ss", str(offset), "-i", str(path), "-t", str(seconds),
        "-ac", "1", "-ar", str(RATE), "-f", "f32le", "pipe:1"], creationflags=subprocess.CREATE_NO_WINDOW)
    return np.frombuffer(samples, dtype="<f4")


def overlay(mix, clip):
    start = max(0, round(float(clip["start"]) * RATE))
    end = min(len(mix), round(float(clip["end"]) * RATE))
    if end <= start:
        return
    skip = max(0, round(float(clip.get("skip", 0)) * RATE))
    source = effect(clip["source"], (end-start+skip)/RATE, max(0, float(clip.get("offset", 0))))
    if skip and len(source):
        source = np.roll(source, -(skip % len(source))) if clip.get("loop") else source[skip:]
    size = end-start if clip.get("loop") else min(len(source), end-start)
    if not len(source) or not size:
        return
    sample = np.resize(source, size) * max(0, min(float(clip["gain"]), 2))
    fade = min(size // 2, round(RATE * max(0, float(clip.get("fade", 0)))))
    if fade:
        ramp = np.linspace(0, 1, fade, dtype=np.float32)
        if not clip.get("cutIn"):
            sample[:fade] *= ramp
        if not clip.get("cutOut"):
            sample[-fade:] *= ramp[::-1]
    mix[start:start+size] += sample


def arrange(project, destination, *, preview=False):
    parts, events = [], []
    issues = []
    fps = project.get("fps", 30)
    if type(fps) is not int or not 12 <= fps <= 120:
        raise ValueError("工程帧率应为 12 至 120 之间的整数")

    def problem(message, **location):
        if not preview:
            raise ValueError(message)
        issues.append(dict(message=message, **location))

    cursor = 0
    lines = project["lines"]
    if not lines:
        raise ValueError("请先添加台词")
    for i, line in enumerate(lines):
        kind = line["kind"]
        n = round(RATE * min(60, max(.1, float(line.get("duration", 2)))))
        zh = line.get("zh", "").strip()
        if not zh:
            problem(f"第 {i+1} 句缺少中文", line=line["id"])
            zh = "待填写中文"
        raw = None
        if kind == "recorded":
            if not line.get("audio"):
                problem(f"第 {i+1} 句还没有关联音频", line=line["id"])
            else:
                try:
                    samples = effect("file:" + line["audio"], 60.1)
                except (OSError, KeyError, ValueError, subprocess.CalledProcessError):
                    problem(f"第 {i+1} 句音频无法读取，请重新导入", line=line["id"])
                else:
                    if not len(samples) or len(samples) > RATE * 60:
                        problem(f"第 {i+1} 句录音须在 60 秒以内且不能为空", line=line["id"])
                    else:
                        n = len(samples)
                        raw = samples * .84
        if raw is None:
            raw = np.zeros(n, dtype="float32")
        if kind == "recorded" and line.get("trimLength"):
            first = max(0, round(float(line.get("trimStart", 0)) * RATE))
            count = max(1, round(min(60, float(line["trimLength"])) * RATE))
            raw = raw[first:first + count]
            if len(raw) < count:
                raw = np.pad(raw, (0, count - len(raw)))
            n = count
        tick = min(.078, n / RATE * .8 / max(1, len(zh)))
        events.append({**line, "zh": zh, "at": cursor / RATE, "duration": n / RATE,
                       "tick": tick})
        gap = 0 if i == len(lines)-1 else round(RATE * max(0, min(60, float(line.get("gap", .3)))))
        parts.extend((raw, np.zeros(gap, dtype="float32")))
        cursor += n + gap
    tail = min(600, max(0, float(project.get("tail", .4))))
    frames = math.ceil((cursor + round(RATE * tail)) * fps / RATE)
    samples = round(frames * RATE / fps)
    mix = np.concatenate(parts + [np.zeros(samples - cursor, dtype="float32")])
    for clip in project.get("sounds", []):
        try:
            overlay(mix, clip)
        except (OSError, KeyError, ValueError, subprocess.CalledProcessError):
            problem(f"音频「{clip.get('label', '')}」无法读取，请移除或重新导入", clip=clip["id"])
    destination.parent.mkdir(exist_ok=True, parents=True)
    sf.write(destination, np.clip(mix, -.99, .99), RATE)
    return {**project, "lines": events, "frames": frames, "fps": fps, "issues": issues}
