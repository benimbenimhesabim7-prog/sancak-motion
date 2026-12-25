@echo off
setlocal
set "PY=%LOCALAPPDATA%\Programs\Python\Python312\python.exe"
if exist "%~dp0Runtime\python\python.exe" set "PY=%~dp0Runtime\python\python.exe"
if not exist "%PY%" (
 echo Install Python 3.12 x64 for this user in its default location.
 echo https://www.python.org/downloads/windows/
 pause
 exit /b 1
)
"%PY%" -I -B "%~dp0MotionTools.py"
if errorlevel 1 pause
