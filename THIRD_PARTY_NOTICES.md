# 第三方说明

此仓库发布源码，不附带第三方二进制、运行库、图片、字体、音频、角色数据或模型权重。安装和运行时使用下列独立依赖，依其各自授权获得，不适用本仓库的 MIT 授权。

| 依赖 | 用途 |
| --- | --- |
| [Python](https://www.python.org/)、[aiohttp](https://github.com/aio-libs/aiohttp) | 启动本地工作台和处理请求 |
| [NumPy](https://github.com/numpy/numpy)、[SoundFile](https://github.com/bastibe/python-soundfile)、[libsndfile](https://github.com/libsndfile/libsndfile) | 配置音轨；SoundFile 的预构建包可能附带 libsndfile |
| [FFmpeg](https://ffmpeg.org/legal.html) | 外部可执行文件，用于声音解码和 MP4 导出；具体许可随所装构建而定 |
| Edge、Chrome、Windows 系统字体 | 在本机显示工作台 |
| [Playwright](https://github.com/microsoft/playwright) | 开发验证；使用工作台无需安装 |

本项目与游戏权利人没有隶属或授权关系。作者导入的图片、录音和其他材料不因使用本软件而改变授权。
