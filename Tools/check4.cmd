@echo off
setlocal
cd /d "%~dp0.."
call "C:\Program Files (x86)\Microsoft Visual Studio\2022\BuildTools\VC\Auxiliary\Build\vcvars64.bat" >nul
if errorlevel 1 exit /b 1
set "BUILD4=%LOCALAPPDATA%\SancakMotion\Ozz71Public"
set "CMAKE4=C:\Program Files (x86)\Microsoft Visual Studio\2022\BuildTools\Common7\IDE\CommonExtensions\Microsoft\CMake"
set "PATH=%CMAKE4%\CMake\bin;%CMAKE4%\Ninja;%PATH%"
cmake -G Ninja -S "Eklentiler4\ozz-animation" -B "%BUILD4%" -DCMAKE_BUILD_TYPE=Release -Dozz_build_fbx=OFF -Dozz_build_gltf=OFF -Dozz_build_tests=OFF -Dozz_build_howtos=OFF -Dozz_build_tools=OFF -Dozz_build_samples=OFF -Dozz_build_postfix=OFF || exit /b 1
cmake --build "%BUILD4%" --target ozz_animation_offline --parallel 3 || exit /b 1
if not exist Runtime\obj4 mkdir Runtime\obj4
if "%1"=="lib" exit /b 0
cl /nologo /std:c++17 /EHsc /O2 /MT /DNDEBUG /utf-8 /I Eklentiler4\JoltPhysics /I Eklentiler4\ozz-animation\include Tools\check4.cpp /FoRuntime\obj4\ /FeRuntime\check4.exe "%BUILD4%\src\animation\offline\ozz_animation_offline.lib" "%BUILD4%\src\animation\runtime\ozz_animation.lib" "%BUILD4%\src\base\ozz_base.lib"
exit /b %errorlevel%
