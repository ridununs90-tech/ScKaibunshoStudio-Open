import json
import os
from shutil import which
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
FFMPEG = os.getenv("SC_FFMPEG") or which("ffmpeg")
WORK = Path(os.getenv("SC_WORK", str(ROOT / "开放版作品")))
MEDIA = WORK / "导入"
PROJECTS = WORK / "工程"


def read(path):
    return json.loads(path.read_text(encoding="utf-8-sig"))


def write_json(path, data):
    path.parent.mkdir(parents=True, exist_ok=True)
    temp = path.with_suffix(".tmp")
    temp.write_text(json.dumps(data, ensure_ascii=False, indent=2, allow_nan=False), encoding="utf-8")
    temp.replace(path)
