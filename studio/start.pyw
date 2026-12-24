import ctypes
import os
import sys
import traceback
from pathlib import Path

root = Path(__file__).resolve().parents[1]
work = Path(os.getenv("SC_WORK", str(root / "开放版作品")))
work.mkdir(parents=True,exist_ok=True)
mutex = ctypes.windll.kernel32.CreateMutexW(None, False, "Local\\ScKaibunshoStudioOpenV1")
if ctypes.windll.kernel32.GetLastError() == 183:
    ctypes.windll.user32.MessageBoxW(None, "工作台已在运行。若刚关闭，请稍等十秒再打开。", "ScKaibunshoStudio", 64)
    sys.exit()
with (work / "启动日志.txt").open("w", encoding="utf-8") as log:
    sys.stdout = sys.stderr = log
    try:
        import asyncio
        import server
        sys.argv.append("--app")
        asyncio.run(server.main())
    except Exception as exc:
        traceback.print_exc()
        ctypes.windll.user32.MessageBoxW(None, f"{exc}\n请查看开放版作品目录下的启动日志。", "ScKaibunshoStudio", 16)
