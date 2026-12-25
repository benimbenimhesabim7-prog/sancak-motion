# Sancak Motion 7.1.1

## Kimodo ve hareket araçları

Uygulama içinde **Üret → Araçları kur ve yönet → Kimodo → Kur** yolunu izle. CPU/Vulkan motoru pakete dahil. Yaklaşık 9,28 GB model dosyası onayınla ayrıca indirilir. Düzenleyicide **Üret → Kararlı yürüyüş** seç. [Sekiz araç için kurulum ve lisanslar](MOTION-TOOLS.md). Built with Meta Llama 3.


[Windows x64 sürümünü indir](https://github.com/benimbenimhesabim7-prog/sancak-motion/releases/latest) · [Yürüyüş videosu](docs/walk.mp4) · [English](README.md)

Sancak Motion ile iskeletli karakterleri pozlayabilir, hareketleri zaman çizelgesinde düzenleyebilir ve animasyon eğrilerini değiştirebilirsin.

![Sancak Motion düzenleyicisi](docs/studio.png)

Jay karakteri Blender Studio tarafından hazırlandı. Mesh2Motion üzerinden uyarlanan model CC BY lisanslıdır. [Kaynaklar ve lisanslar](NOTICE.md)

## İlk animasyonun

1. Windows x64 üzerinde .NET Framework 4.8 ve Edge WebView2 Runtime gerekir. ZIP dosyasının tamamını yazma iznin olan bir klasöre çıkar. **Sancak Motion 7.1.exe** dosyasını aç.
2. **İçe aktar** düğmesiyle **examples/walk.sancak** dosyasını seç. Boşluk tuşuyla hareketi oynatıp durdur.
3. Zaman çizelgesinden bir kare seç. Kemiği seçip **E** tuşuyla döndürme aracına geç. Renkli halkayı sürükle. **Ctrl+Z** değişikliği geri alır.
4. **Kaydet** ile çalışmanı **Outputs/V71** klasörüne yaz. Tekrar düzenlemek için kaydettiğin dosyayı içe aktar.

## Kaynaktan derleme

Proje kökünde PowerShell ile **./build.ps1** çalıştır. İlk derlemede Microsoft WebView2 SDK indirilir ve dosya özeti doğrulanır. Blender işlemleri standart konumda Blender 5.3 gerektirir. [Derleme ve test bilgileri](docs/build.md)

Bu sürüm Jay ile açılır. Özel Bozova sahneleri, kılıç talimi, eski test verileri, BP Retarget, Kimodo ağırlıkları ve MediaPipe poz modeli pakete dahil değildir. Bunlara bağlı araçlar ek kurulum olmadan çalışmaz.

Özgün düzenleyici ve entegrasyon kodu [GPL-3.0-or-later](LICENSE) lisanslıdır.
