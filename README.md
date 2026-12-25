# Sancak Motion 7.1.1

## Kimodo • Motion tools

In Sancak Motion open **Üret → Araçları kur ve yönet → Kimodo → Kur** for the bundled CPU/Vulkan engine and separate 9.28 GB model download. Choose **Üret → Kararlı yürüyüş** in the editor. [Installation, licenses and eight tool options](MOTION-TOOLS.md). Built with Meta Llama 3.


[**Download for Windows x64**](https://github.com/benimbenimhesabim7-prog/sancak-motion/releases/latest) · [Türkçe kılavuz](README_TR.md) · [Walking demo](docs/walk.mp4) · [Contributing](CONTRIBUTING.md)

Edit skeletal animation on Windows. Pick a motion, pose a character with inverse kinematics, adjust timing in the curve editor and save a project you can reopen. The interface is in Turkish.

![Jay in the animation editor](docs/studio.png)

*Jay by Blender Studio, CC BY, adapted via Mesh2Motion. [Credits and licenses](NOTICE.md).*

## Try the walking cycle

1. Extract the entire Windows archive to a writable folder. Open **Sancak Motion 7.1.exe**. Keep the folders next to the executable.
2. Choose **İçe aktar** (Import) and open [walk.sancak](examples/walk.sancak). Press Space to play or pause. Drag the playhead to a foot contact.
3. Select a bone, press **E** and rotate the handle. Use **Ctrl+Z** to undo. Choose **Kaydet** (Save) to create a project in Outputs/V71.

![Walking clip timeline](docs/walk.png)

## Build on Windows

Use Windows x64 with .NET Framework 4.8, Edge WebView2 Runtime and PowerShell. From the repository root run the following commands. The build downloads the pinned Microsoft WebView2 SDK from NuGet and checks its SHA-256 before compiling the desktop host.

~~~powershell
./build.ps1
& './Sancak Motion 7.1.exe'
~~~

For optional FBX and track inspection helpers, install Visual Studio 2022 Build Tools with Desktop development with C++ and CMake in the default location. Run Tools/native4.cmd and Tools/check4.cmd from the root. Blender operations expect Blender 5.3 in its standard installation directory.

The public edition opens Jay. Private Bozova scenes, sword training, legacy QA fixtures, BP Retarget, Kimodo weights and the optional MediaPipe pose model are excluded. Features that require those resources are unavailable. See [build notes](docs/build.md) for the optional pose model and tests.

Original editor and integration code is available under [GPL-3.0-or-later](LICENSE). Bundled libraries and assets retain their [own terms](NOTICE.md).
