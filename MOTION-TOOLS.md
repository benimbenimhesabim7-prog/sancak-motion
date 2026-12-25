# Motion tools • Hareket araçları

**Windows x64 • Sancak Motion 7.1.1** | [English guide](README.md) · [Türkçe](README_TR.md)

ZIP dosyasını çıkar. Windows paketinde Python hazırdır. **Üret → Araçları kur ve yönet** menüsünü aç, aracı seç ve kurulum düğmesine bas. Alternatif komut satırı menüsü MotionTools.cmd dosyasıdır. İndirmeler için internet gerekir. Kamera veya mikrofon bu kurulumla başlatılmaz.

Extract the full package. The Windows release includes embedded Python. Choose **Üret → Araçları kur ve yönet**, select a tool and click the action button. For a source checkout use [Python 3.12 x64](https://www.python.org/downloads/windows/) in its default per-user location. Open **MotionTools.cmd**, select a number, then enter 0 to quit. The editor looks for Python under %LOCALAPPDATA%/Programs/Python/Python312. The installer verifies downloaded files with SHA-256. Optional tools have separate terms. Review those before use.

| # | Tool | Kurulum / Setup |
|---|---|---|
| 1 | Kimodo | CPU + Vulkan motoru pakettedir. Model koşullarını incele, Kur düğmesine bas (komut satırında YES yaz). Review the model terms below and click Kur (or type YES in the command line menu) to download about 9.28 GB. Allow 14 GB free. |
| 2 | [MediaPipe](https://ai.google.dev/edge/mediapipe/solutions/vision/pose_landmarker) | Video poz takibi için Lite modelini kurar. Installs the pose model in Eklentiler4/vision. |
| 3 | [JustRigIt](https://github.com/SuddleMercury/justrigit) | Yerel rigleme sayfasını kurar. Installs the local HTML tool without GEM-X weights. |
| 4 | [Stunt Double](https://github.com/arishapiro/StuntDouble/releases/tag/v4.296) | Taşınabilir sürümü açar. Review EULA.txt, especially the separate terms for sample motion data. |
| 5 | [FreeMoCap](https://github.com/freemocap/freemocap/releases/tag/v2.0.0-alpha.26) | Windows CPU paketini indirir. Portable extraction requires standard 64-bit 7-Zip. Otherwise run the downloaded installer separately. Check telemetry preferences before capture. |
| 6 | [PoseCap](https://github.com/CorridorTech/PoseCap/releases/tag/v1.0.8-win.2) | Blender eklentisi ve MediaPipe bootstrap arşivlerini indirir. Follow the upstream bootstrap steps. PEAR and SMPL-X excluded. |
| 7 | [FreeClipMoCap](https://github.com/rnsfh/FreeClipMoCap) | Kaynak arşivini indirir. Extract and follow the upstream Tools/build_extension.py instructions to generate the Blender add-on. Review the upstream privacy notes. |
| 8 | [Rigger](https://github.com/asu37/Rigger) | Paketteki kaynaktan Blender eklentisini hazırlar. Builds an installable extension ZIP from the included source. |

**Blender 5.3** is an external installation. Options 6–8 prepare files in **%LOCALAPPDATA%/SancakMotion/V5/downloads**. Blender içinde Preferences → Get Extensions → Install from Disk ile hazır eklenti ZIP dosyasını seç. Do not install a source archive as an extension. Balance Point and Ragdoll Kitten code is already included in Kaynak.

## Kimodo

Jay ile **Üret → Yenile → Kararlı yürüyüş** seç. İlk denemede 2 saniye ve 12 adım kullan. Üretim tamamlanınca Kaydet düğmesine bas. Bozova kılıç komutu özel sahne gerektirir. Model dosyaları **%LOCALAPPDATA%/SancakMotion/V5/weights** altında saklanır. Kurulum yarıda kesilirse 1 seçeneğini tekrar çalıştır.

Choose Jay, open **Üret** (Generate), refresh with **Yenile**, select **Kararlı yürüyüş** and try two seconds at 12 steps. The local runner uses Vulkan when available, with CPU fallback. Requires AVX2/FMA/F16C. After installing the models, running the desktop executable with **--test qa7101** generates a 60-frame walking project in Tests/qa7101 after setup.

**Built with Meta Llama 3.** Model files are downloaded directly from [Kimodo SOMA RP](https://huggingface.co/LocalAI-io/Kimodo-SOMA-RP-v1.1-GGML) and [Llama 3 Kimodo](https://huggingface.co/LocalAI-io/Llama-3-Kimodo-GGML). Read the NVIDIA Open Model License and Meta Llama 3 Community License linked by these model cards. They are separate from the editor GPL. No model files or personal caches are inside Kimodo-Engine.zip.

The engine archive contains Apache-2.0 [Kimodo C++](https://github.com/TheLocalLab/kimodo.cpp-windows/tree/1c2a8614e6254285273a9226de6898dc0849cd5b) and MIT [ggml](https://github.com/ggml-org/ggml/tree/8c63e70982c95ceb862e3a1073a2c1beef75d60a) binaries and notices. To rebuild, extract the linked revisions under %LOCALAPPDATA%/SancakMotion/V5/src using the names in BuildKimodo.cmd. With VS 2022 Build Tools and CMake run BuildKimodo.cmd cpu. For vk also provide the Vulkan SDK under V5/sdk.

![Kimodo integrated in Sancak Motion with Jay by Blender Studio, CC BY](KimodoSetup.png)

The Windows ZIP bundles the [official Python 3.12.10 Windows embeddable distribution](https://www.python.org/downloads/release/python-31210/) with its LICENSE.txt under Runtime/python. Source builds can use the same archive (SHA-256 4acbed6dd1c744b0376e3b1cf57ce906f9dc9e95e68824584c8099a63025a3c3) or the default per-user Python 3.12 installation.
