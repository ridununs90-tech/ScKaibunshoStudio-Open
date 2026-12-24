import re
from paths import MEDIA
IMAGES = {".png", ".webp", ".jpg", ".jpeg"}
AUDIO_EXT = {".mp3", ".m4a", ".wav", ".ogg", ".flac", ".aac"}


def imported(filename):
    if not re.fullmatch(r"[0-9a-f]{32}\.[a-z0-9]{2,5}", filename):
        raise ValueError("导入文件编号无效")
    path = MEDIA / filename
    if path.suffix not in IMAGES | AUDIO_EXT or not path.is_file():
        raise ValueError("导入的素材不存在")
    return path


def sound(key):
    if key.startswith("file:"):
        path = imported(key[5:])
        if path.suffix not in AUDIO_EXT:
            raise ValueError("请选择声音文件")
        return path
    raise KeyError(key)
