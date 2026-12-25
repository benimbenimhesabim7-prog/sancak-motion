@echo off
setlocal
set "BASE=%LOCALAPPDATA%\SancakMotion\V5"
set "SRC=%BASE%\src\kimodo.cpp-windows-1c2a8614e6254285273a9226de6898dc0849cd5b"
set "GG=%BASE%\src\ggml-8c63e70982c95ceb862e3a1073a2c1beef75d60a"
set "VS5=C:\Program Files (x86)\Microsoft Visual Studio\2022\BuildTools"
call "%VS5%\VC\Auxiliary\Build\vcvars64.bat" >nul || exit /b 3
set "DEP=%VS5%\Common7\IDE\CommonExtensions\Microsoft\CMake"
set "VULKAN_SDK=%BASE%\sdk"
set "PATH=%DEP%\CMake\bin;%DEP%\Ninja;%VULKAN_SDK%\Bin;%PATH%"
set "MODE=cpu"
set "GFX=OFF"
if /i "%1"=="vk" (
 set "MODE=vk"
 set "GFX=ON"
)
set "BLD=%BASE%\build-%MODE%"
set "CMAKE_BUILD_PARALLEL_LEVEL=3"
cmake -S "%SRC%" -B "%BLD%" -G Ninja -DCMAKE_BUILD_TYPE=Release -DBUILD_SHARED_LIBS=ON -DKIMODO_ENABLE_VULKAN=%GFX% -DKIMODO_BUILD_TESTS=OFF -DKIMODO_GGML_SOURCE_DIR="%GG%" -DCMAKE_PREFIX_PATH="%VULKAN_SDK%" -DGGML_OPENMP=OFF -DGGML_CCACHE=OFF -DGGML_AVX=ON -DGGML_AVX2=ON -DGGML_F16C=ON -DGGML_FMA=ON -DGGML_NATIVE=OFF || exit /b 4
cmake --build "%BLD%" --target kmd-encode kmd-sample-embedding || exit /b 5
if not exist "%BASE%\bin\%MODE%" mkdir "%BASE%\bin\%MODE%"
for %%N in (kmd-encode.exe kmd-sample-embedding.exe) do copy /y "%BLD%\%%N" "%BASE%\bin\%MODE%\" >nul || exit /b 6
for %%N in ("%BLD%\bin\ggml*.dll") do copy /y "%%~fN" "%BASE%\bin\%MODE%\" >nul || exit /b 7
echo KIMODO_BUILD_PASS %MODE%
