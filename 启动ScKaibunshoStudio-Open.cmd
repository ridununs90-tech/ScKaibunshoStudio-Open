@echo off
setlocal
cd /d "%~dp0"
if defined SC_PYTHON goto custom
if not exist ".venv\Scripts\pythonw.exe" goto missing
start "" ".venv\Scripts\pythonw.exe" -X utf8 -B "studio\start.pyw"
exit /b 0
:custom
if not exist "%SC_PYTHON%" goto missing
start "" "%SC_PYTHON%" -X utf8 -B "studio\start.pyw"
exit /b 0
:missing
echo Python environment not found. Follow README.md to create .venv.
pause
exit /b 1
