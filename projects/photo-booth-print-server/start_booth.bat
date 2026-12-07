@echo off
setlocal
cd /d "%~dp0"

if not exist ".venv\Scripts\python.exe" (
    echo [ERROR] Virtual environment .venv not found in %~dp0 >> booth.log
    exit /b 1
)

if /i "%~1"=="--worker" goto :run

start "PhotoBooth Print Server" /min cmd /c ""%~f0" --worker"
exit /b 0

:run
set "VIRTUAL_ENV=%~dp0.venv"
set "PATH=%VIRTUAL_ENV%\Scripts;%PATH%"
set PYTHONUNBUFFERED=1
echo ================================================== >> booth.log
echo Starting Photo Booth Print Server at %DATE% %TIME% >> booth.log
".venv\Scripts\python.exe" app.py >> booth.log 2>&1
