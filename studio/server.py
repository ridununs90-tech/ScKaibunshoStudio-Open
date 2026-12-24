import asyncio
import json
import os
import re
import socket
import subprocess
import sys
import time
import uuid
from pathlib import Path

from aiohttp import web, ClientError, ClientSession, ClientTimeout

from library import IMAGES, AUDIO_EXT, imported
from mix import arrange, safe_id
from paths import FFMPEG, WORK, MEDIA, PROJECTS, read, write_json

HERE = Path(__file__).parent
WEB = HERE / "web"
routes = web.RouteTableDef()
mixes = {}
encoders = {}
profiles = WORK / "角色设置.json"
trash = WORK / "工程回收站"
backups = WORK / "工程备份"
saved_this_session = set()
providers = WORK / "写作供应商.json"
last_seen = time.monotonic()
connections = set()


@web.middleware
async def local_only(req, handler):
    if req.host != req.app["host"] or req.headers.get("Origin", req.app["origin"]) != req.app["origin"]:
        raise web.HTTPForbidden()
    try:
        return await handler(req)
    except (ValueError, OSError, KeyError, TypeError, subprocess.CalledProcessError) as exc:
        raise web.HTTPBadRequest(text=str(exc)) from exc


@routes.get("/")
async def home(req):
    return web.FileResponse(WEB / "index.html")


@routes.get("/connect")
async def monitor(req):
    global last_seen
    ws = web.WebSocketResponse(heartbeat=12)
    await ws.prepare(req)
    connections.add(ws)
    print("工作台窗口已连接", flush=True)
    try:
        async for _ in ws:
            pass
    finally:
        connections.discard(ws)
        last_seen = time.monotonic()
        print("窗口连接已关闭", flush=True)
    return ws


@routes.get("/library")
async def library(req):
    return web.json_response(dict(profiles=read(profiles) if profiles.exists() else {}))


@routes.post("/profiles")
async def save_profiles(req):
    write_json(profiles, await req.json())
    return web.json_response(True)


@routes.get("/projects")
async def projects(req):
    folder = trash if req.query.get("trash") == "1" else PROJECTS
    paths = sorted(folder.glob("*.json"), key=lambda p: p.stat().st_mtime, reverse=True)
    results = []
    for path in paths:
        try:
            p = read(path)
            if p.get("format") != "sc-open-1":
                continue
            results.append(dict(id=path.stem, title=p["title"], updated=path.stat().st_mtime,
                                cast=p.get("cast",[]), lines=len(p.get("lines",[])),
                                acts=len(p.get("acts",[])) or 1))
        except (ValueError, KeyError, OSError):
            continue
    return web.json_response(results)


def project_path(key, folder=PROJECTS):
    if not re.fullmatch("[a-f0-9]{32}", key):
        raise ValueError("工程编号无效")
    return folder / (key + ".json")


@routes.post("/projects/{id}/{action:trash|restore}")
async def move_project(req):
    key = req.match_info["id"]
    src, dest = project_path(key), project_path(key, trash)
    if req.match_info["action"] == "restore":
        src, dest = dest, src
    if dest.exists() or not src.is_file():
        raise ValueError("工程状态已变化，请刷新工程列表")
    if read(src).get("format") != "sc-open-1":
        raise ValueError("旧版工程请用原版管理")
    dest.parent.mkdir(parents=True, exist_ok=True)
    src.rename(dest)
    return web.json_response(True)


@routes.get("/project/{id}")
async def load(req):
    project = read(project_path(req.match_info["id"]))
    if project.get("format") != "sc-open-1":
        raise ValueError("旧版工程请用原版打开，开放版不会修改它。")
    return web.json_response(project)


@routes.post("/project/{id}")
async def save(req):
    project = await req.json()
    if project.get("format") != "sc-open-1":
        raise ValueError("只允许保存开放版工程")
    if project.get("id") != req.match_info["id"] or not project.get("title", "").strip():
        raise ValueError("请先为工程命名")
    key = project["id"]
    path = project_path(key)
    acts = {a["id"] for a in project.get("acts") or []}
    if acts and any(line.get("act") and line["act"] not in acts for line in project.get("lines", [])):
        raise ValueError("台词所属幕不存在，请重新打开工程核对")
    # A session checkpoint survives subsequent autosaves, unlike a rolling .tmp.
    if key not in saved_this_session and path.is_file():
        previous = read(path)
        if previous.get("format") != "sc-open-1":
            raise ValueError("不能覆盖旧版工程")
        if previous == project:
            return web.json_response(True)
        write_json(project_path(key, backups), previous)
    write_json(path, project)
    saved_this_session.add(key)
    return web.json_response(True)


@routes.post("/import")
async def upload(req):
    ext = Path(req.query["name"]).suffix.lower()
    if ext not in IMAGES | AUDIO_EXT:
        raise ValueError("支持 JPG、PNG、WebP、MP3、WAV、M4A、OGG、FLAC、AAC")
    MEDIA.mkdir(exist_ok=True)
    path = MEDIA / (uuid.uuid4().hex + ext)
    try:
        with path.open("xb") as stream:
            async for chunk in req.content.iter_chunked(256*1024):
                stream.write(chunk)
    except BaseException:
        path.unlink(missing_ok=True)
        raise
    return web.json_response(dict(id=path.name, name=req.query["name"], kind="image" if ext in IMAGES else "audio"))


@routes.get("/file/{name}")
async def file(req):
    return web.FileResponse(imported(req.match_info["name"]))


@routes.post("/chat")
async def chat(req):
    data = await req.json()
    base = endpoint(data["base"])
    headers = {"Authorization": "Bearer " + data["key"]} if data.get("key") else {}
    try:
        return await complete(data, base, headers)
    except asyncio.TimeoutError:
        raise ValueError("写作服务响应超时，请稍后重试") from None
    except ClientError:
        raise ValueError("无法连接写作服务，请检查接口地址、网络或本机服务") from None


def endpoint(value):
    base = re.sub(r"/(?:chat/completions|models)$", "", value.strip().rstrip("/"))
    if not re.fullmatch(r"(?:http://(?:127\.0\.0\.1|localhost)(?::\d{1,5})?|https://[\w.-]+(?::\d{1,5})?)(/[\w./-]*)?", base):
        raise ValueError("请用本机 HTTP 或 HTTPS 接口地址，不要包含查询参数")
    return base


def candidates(base):
    if base.endswith("/v1"):
        return [base, base[:-3]]
    if re.search(r"/v\d+(?:beta)?$", base):
        return [base]
    return [base, base + "/v1"]


@routes.get("/providers")
async def saved_providers(req):
    return web.json_response(read(providers) if providers.exists() else [])


@routes.post("/providers")
async def save_providers(req):
    entries = []
    for p in await req.json():
        entries.append(dict(id=safe_id(p["id"]), base=endpoint(p["base"]), name=p["name"].strip()[:60],
                            model=p["model"].strip()[:200], models=[str(k)[:200] for k in p["models"][:1000]]))
    write_json(providers, entries)
    return web.json_response(entries)


@routes.post("/models")
async def list_models(req):
    data = await req.json()
    headers = {"Authorization": "Bearer " + data["key"]} if data.get("key") else {}
    try:
        async with ClientSession(timeout=ClientTimeout(total=15), headers=headers) as session:
            for base in candidates(endpoint(data["base"])):
                async with session.get(base + "/models", allow_redirects=False) as r:
                    if r.status in (404,405) or (r.status == 200 and r.content_type == "text/html"):
                        continue
                    check_response(r.status)
                    payload = await r.json(content_type=None)
                    models = [m["id"] for m in payload.get("data", []) if isinstance(m,dict) and m.get("id")]
                    if models:
                        return web.json_response(dict(base=base, models=models))
    except (ClientError, asyncio.TimeoutError):
        raise ValueError("无法读取模型列表，请检查地址或手动填写模型名") from None
    raise ValueError("没有找到模型列表，可手动填写模型名")


def check_response(status):
    if status != 200:
        error = {401:"请检查 API 密钥", 402:"余额不足", 403:"当前密钥没有访问权限",
                 404:"请检查接口地址和模型名", 429:"请求过于频繁，请稍后重试"}
        raise ValueError(f"写作服务返回 {status}，" + error.get(status, "请检查地址和模型名"))


async def complete(data, base, headers):
    async with ClientSession(timeout=ClientTimeout(total=240), headers=headers) as session:
        model = data.get("model", "").strip()
        if not model:
            async with session.get(base + "/models", allow_redirects=False) as r:
                check_response(r.status)
                models = (await r.json())["data"]
                if not models:
                    raise ValueError("写作服务没有可用模型")
                model = models[0]["id"]
        payload = dict(model=model, messages=data["messages"], stream=False)
        if base in ("https://api.deepseek.com", "https://api.deepseek.com/v1"):
            payload.update(thinking={"type":"disabled"}, max_tokens=min(8192, max(64, int(data.get("limit", 4096)))))
        for url in candidates(base):
            async with session.post(url + "/chat/completions", allow_redirects=False, json=payload) as r:
                if r.status in (404,405):
                    continue
                check_response(r.status)
                choices = (await r.json()).get("choices")
                if not choices or not choices[0].get("message", {}).get("content"):
                    raise ValueError("写作服务没有返回正文，请重试")
                if choices[0].get("finish_reason") == "length":
                    raise ValueError("回复超出长度，请将当前幕拆短后重试")
                return web.json_response(choices[0]["message"]["content"])
        check_response(404)


@routes.post("/prepare")
async def prepare(req):
    project = await req.json()
    token = uuid.uuid4().hex
    mix = WORK / "缓存" / (token + ".wav")
    plan = await asyncio.to_thread(arrange, project, mix, preview=req.query.get("preview") == "1")
    mixes[token] = (plan, mix)
    for old in list(mixes)[:-4]:
        if old not in encoders:
            try:
                mixes[old][1].unlink(missing_ok=True)
                mixes.pop(old)
            except PermissionError:
                pass
    return web.json_response({**plan, "token":token, "names":project.get("names", {})})


@routes.get("/mix/{token}")
async def audio(req):
    return web.FileResponse(mixes[req.match_info["token"]][1])


async def abandon(token):
    proc = encoders.pop(token, None)
    if proc:
        if proc.returncode is None:
            proc.kill()
        await proc.wait()
        (WORK / "导出" / f"{token}.partial.mp4").unlink(missing_ok=True)


@routes.post("/abort/{token}")
async def abort(req):
    await abandon(req.match_info["token"])
    return web.json_response(True)


@routes.post("/folder")
async def folder(req):
    path = WORK / "导出"
    path.mkdir(exist_ok=True)
    os.startfile(path)
    return web.json_response(True)


@routes.post("/encode/{token}")
async def encode(req):
    token = req.match_info["token"]
    plan, mix = mixes[token]
    if not FFMPEG:
        raise ValueError("未找到 FFmpeg。请将 FFmpeg 加入 PATH，或设置 SC_FFMPEG。")
    if plan.get("issues"):
        raise ValueError("请先处理时间轴上标记的问题")
    title = re.sub(r'[^\w，。 ·-]', "", plan["title"])[:60].strip() or "短片"
    dest = WORK / "导出"
    dest.mkdir(exist_ok=True)
    video = dest / f"{title}-{uuid.uuid4().hex[:6]}.mp4"
    temp = dest / f"{token}.partial.mp4"
    if token not in encoders:
        if temp.exists():
            raise ValueError("请重新打开剪辑页再导出")
        proc = await asyncio.create_subprocess_exec(
            str(FFMPEG), "-loglevel", "error", "-n", "-f", "image2pipe",
            "-framerate", str(plan["fps"]), "-vcodec", "mjpeg", "-i", "pipe:0",
            "-i", str(mix), "-c:v", "libx264", "-preset", "veryfast", "-crf", "16",
            "-pix_fmt", "yuv420p", "-c:a", "aac", "-b:a", "192k", "-movflags",
            "+faststart", str(temp), stdin=asyncio.subprocess.PIPE,
            creationflags=subprocess.CREATE_NO_WINDOW)
        encoders[token] = proc
    proc = encoders[token]
    async for chunk in req.content.iter_chunked(65536):
        proc.stdin.write(chunk)
        await proc.stdin.drain()
    if req.query.get("finish"):
        proc.stdin.close()
        rc = await proc.wait()
        encoders.pop(token, None)
        if rc:
            raise web.HTTPInternalServerError(text="编码失败")
        temp.rename(video)
        return web.json_response({"path":str(video)})
    return web.json_response({"ok":True})


async def main():
    global last_seen
    WORK.mkdir(parents=True, exist_ok=True)
    app = web.Application(middlewares=[local_only], client_max_size=8*1024*1024)
    app.add_routes(routes)
    app.router.add_static("/web", WEB)
    sock = socket.socket()
    sock.bind(("127.0.0.1", 0))
    app["host"] = "127.0.0.1:" + str(sock.getsockname()[1])
    app["origin"] = "http://" + app["host"]
    runner = web.AppRunner(app)
    await runner.setup()
    await web.SockSite(runner, sock).start()
    print(app["origin"], flush=True)
    try:
        if "--desktop" in sys.argv:
            await asyncio.to_thread(sys.stdin.buffer.read, 1)
        elif "--app" in sys.argv:
            browser = next((p for p in (
                Path("C:/Program Files/Google/Chrome/Application/chrome.exe"),
                Path("C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe")
            ) if p.exists()), None)
            if not browser:
                raise FileNotFoundError("找不到 Chrome 或 Edge")
            checking = os.getenv("SC_STUDIO_CHECK") == "1"
            target = (["--headless=new", app["origin"]] if checking else ["--app=" + app["origin"]])
            window = subprocess.Popen([str(browser), "--no-first-run", "--no-default-browser-check",
                              "--disable-background-mode", "--window-size=1480,940",
                              "--user-data-dir=" + str(WORK / ("缓存/检查" if checking else "缓存/窗口")),
                              *target], stdout=subprocess.DEVNULL, stderr=sys.stderr if checking else subprocess.DEVNULL)
            last_seen = time.monotonic() + 40
            if checking:
                for _ in range(18):
                    if connections or window.poll() is not None:
                        break
                    await asyncio.sleep(1)
                await asyncio.sleep(2)
                if window.poll() is None:
                    window.terminate()
                last_seen = time.monotonic()
            while connections or time.monotonic() - last_seen < 10:
                await asyncio.sleep(1)
        else:
            await asyncio.Event().wait()
    finally:
        for token in list(encoders):
            await abandon(token)
        await runner.cleanup()
        for _, path in mixes.values():
            path.unlink(missing_ok=True)
        print("后台已退出", flush=True)


if __name__ == "__main__":
    asyncio.run(main())
