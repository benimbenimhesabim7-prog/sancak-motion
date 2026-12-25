@echo off
setlocal
cd /d "%~dp0.."
call "C:\Program Files (x86)\Microsoft Visual Studio\2022\BuildTools\VC\Auxiliary\Build\vcvars64.bat" >nul
if errorlevel 1 exit /b 1
if not exist Runtime\obj4 mkdir Runtime\obj4
cl /O2 /nologo /utf-8 /MT /I Eklentiler4\ufbx Tools\fbx4.c Eklentiler4\ufbx\ufbx.c /FoRuntime\obj4\ /FeRuntime\fbx4.exe
exit /b %errorlevel%
