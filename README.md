# ScKaibunshoStudio Open

一个 Windows 本地创作工作台，把分幕剧本、静态立绘、图片道具和录音排成可导出的短片。

- 在「大纲」创建分幕和角色，在「视觉」导入并关联自己的立绘。
- 在「剧本」写台词，可关联导入的录音；在「剪辑」安排图片、对话和音轨。
- 选中时间轴片段，按 `Delete` 删除，按 `S` 从播放头切分。道具图片支持基础绿幕抠图。
- 在「工程」设置帧率和运动模糊。安装 FFmpeg 后可导出 MP4。

## Windows 安装

安装 [Python 3.12](https://www.python.org/downloads/) 和 Edge 或 Chrome。下载本仓库并解压，在该目录打开 PowerShell：

```powershell
py -3.12 -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
.\启动ScKaibunshoStudio-Open.cmd
```

从 [FFmpeg 官网](https://ffmpeg.org/download.html) 获取包含 H.264 编码器（`libx264`）的 Windows 构建。把 `ffmpeg.exe` 加到 `PATH`，或在启动前设置 `$env:SC_FFMPEG = 'C:\你的路径\ffmpeg.exe'`。没有 FFmpeg 也可以写作和剪辑。

工程、导入的素材、备份和启动日志默认放在 `开放版作品` 文件夹里。建议定期备份整个目录。首次使用可以先导入一张图片、一段录音，建一个短工程试导出。写作助手是可选功能；使用它时，生成请求会发送给你配置的服务商。

## 版本边界

Open 使用独立的工程格式，现有完整版工程继续用完整版打开。Open 不含人物骨骼播放、TTS、游戏素材、字体文件或模型权重。你可以导入自己有权使用的图片和录音。

本仓库原创代码以 [MIT](LICENSE) 发布。外部依赖见 [第三方说明](THIRD_PARTY_NOTICES.md)。
