# FrameBridge — Cubase ve Nuendo için yerel video ve harici altyazılar

[English](../README.md) · [Deutsch](README.de.md) · [Français](README.fr.md) · [Español](README.es.md) · [Italiano](README.it.md) · [Português (Brasil)](README.pt-br.md) · [Polski](README.pl.md) · **Türkçe** · [Русский](README.ru.md) · [Українська](README.uk.md) · [日本語](README.ja.md) · [简体中文](README.zh.md) · [한국어](README.ko.md)

[![Windows x64](https://img.shields.io/badge/Windows-x64-2b6cb0)](#sürüm-dosyası-kontrolü) [![Cubase 8–16](https://img.shields.io/badge/Cubase-8%E2%80%9316-2b6cb0)](#desteklenen-cubase-ve-nuendo-sürümleri) [![Nuendo 10–15](https://img.shields.io/badge/Nuendo-10%E2%80%9315-2b6cb0)](#desteklenen-cubase-ve-nuendo-sürümleri) [![VirusTotal 0/60](https://img.shields.io/badge/VirusTotal-0%2F60-2f9e5b)](https://www.virustotal.com/gui/file/44a7d61979b187f3032beeb3bc2e9348bb1427e43183dcd7ed2156423a181623/detection) [![Beta 4](https://img.shields.io/badge/release-Beta%204-6b7280)](#sürüm-dosyası-kontrolü) [![Featured in MultiLingual](https://img.shields.io/badge/featured%20in-MultiLingual-c2410c)](https://multilingual.com/framebridge-beta-3-expands-dubbing-localization-workflow/)

[![Nuendo’nun yerel video kanalında çalışan FrameBridge — demoyu izlemek için tıklayın](../media/poster.png)](https://youtu.be/qJqN0ybHV8E)

Yukarıda Cubase 11 Pro’da kısa bir video rehberi var: SRT altyazı dosyasıyla birlikte bir MKV ve SDR olarak gösterilen bir HDR MKV. [YouTube’daki uzun sürüm](https://youtu.be/NjNHtkc8-OE): tek bir kesintisiz çekim, canlı içe aktarma — MKV (HEVC 4K 10-bit, HDR dahil), OGV (Theora), MXF (DNxHR 4K), MOV (ProRes 4444 4K) ve birkaç altyazı formatı.

**[Web sitesi](https://framebridge.cc/tr/)** · **[Satın al](https://www.creem.io/payment/prod_vhrQNgibUBvDcUt13M0f1)** · **[Satın almadan önce kontrol edin](https://framebridge.cc/tr/#check)**

FrameBridge, Windows x64’teki Cubase ve Nuendo’nun yerel video motorunu genişletir. Modern video formatları yerel video kanalında (Video Track) açılır ve yerleşik Video Player’da oynatılır; harici altyazı dosyaları ise görüntünün üzerinde otomatik olarak gösterilir — medyayı dönüştürmeden ve altyazıları videoya gömmeden. Nuendo’da bunlar marker olarak da içe aktarılır.

**Cubase veya Nuendo “Invalid or not supported file!” mi diyor?** FrameBridge tam da bu mesaj için yapıldı. Cubase ve Nuendo bu mesajı, yerleşik video motoru dosyanın kapsayıcısını, kodeğini veya kare hızını işleyemediğinde gösterir: MKV, WebM, MXF, iPhone gibi telefonlardan gelen HEVC, değişken kare hızlı video. FrameBridge bu dosyaları kendi kod çözücüsüyle okur. Dosyanız yine de açılmazsa 14 gün içinde ücretin tamamı iade edilir.

## Başlıca avantajlar

- **Yerel video kanalında modern formatlar**: MKV, WebM, MXF, HEVC, AV1, ProRes 4444 ve daha birçoğu yerleşik Video Player’da dönüştürme olmadan oynar.
- **Görüntünün üzerinde harici altyazılar**: `film.srt` dosyasını `film.mkv` yanına koyun; altyazı dosyasındaki değişiklikler anında görünür. Video dosyası asla değiştirilmez.
- **Dublaj için yapıldı**: ses mühendisi için ikinci video penceresi, rol bilgili dublaj metinlerinden doğrudan altyazı.
- **Altyazılardan ve dublaj metinlerinden Nuendo marker’ları**: File → Import → CSV Marker artık SRT, ASS, STL, DOCX, PDF, XLSX ve diğerlerini de alır. CSV hazırlamak gerekmez.
- **Eklenti değildir**: eklenti yuvası yok, her projede bir şey yüklemek yok, MTC senkronu yok, codec paketi yok. UNINSTALL.cmd ile birebir geri alma.

<details>
<summary>Tüm özellikler</summary>

- Cubase/Nuendo’nun yerel video kanalı ve yerleşik Video Player’ı ile çalışır.
- Pakete dahil FFmpeg kütüphaneleri (LGPL) sayesinde genişletilmiş kapsayıcı ve codec desteği.
- Harici altyazı dosyaları otomatik olarak yüklenir ve görüntünün üzerinde gösterilir; altyazı dosyasında yapılan değişiklikler anında yansır — içe aktarmadan sonra eklenen veya yeniden adlandırılan dosya bile, yeniden içe aktarmaya gerek kalmadan. Video dosyasının kendisi asla değiştirilmez.
- Tüm altyazı formatları tek tip bir görünümle (SRT görünümüyle) gösterilir. Blu-ray PGS/SUP ve DVD VobSub görüntüleri, Windows’un yerleşik OCR özelliğiyle metin olarak okunur.
- Dublaj için ikinci video penceresi: oyuncu oynatıcıyı başka bir ekranda izlerken ses mühendisi için Cubase/Nuendo Video Player’ın canlı kopyası.
- Sonraki replik ipucu: oyuncunun oynatıcısında geçerli altyazının altında sonraki replik (isteğe bağlı, varsayılan olarak kapalı).
- “Yalnızca ikinci video penceresi” modu (isteğe bağlı): görüntü, altyazılar ve marker’lar Cubase/Nuendo’nun kendisinde kalır, FrameBridge yalnızca ses mühendisi için kopyayı ekler.
- Rol bilgili dublaj metinlerinden ve diyalog listelerinden doğrudan altyazı: PDF, DOCX, DOC, XLSX, XLS, RTF, ODT, ODS, TXT, CSV, .detx ve Pro Tools metin dışa aktarımı.
- Nuendo 10, 12, 13, 14 ve 15: aynı altyazı dosyaları ve dublaj metinleri, replikler ve rollerle birlikte marker olarak içe aktarılır — **File → Import → CSV Marker**. Cubase’de CSV’den marker içe aktarma yoktur.
- Ayrı bir video oynatıcı, codec paketi veya LAV Filters gerekmez.
- VST eklentisi değildir: eklenti yuvası, her projede bir şey yüklemek ya da MTC senkronu gerekmez; FrameBridge doğrudan yerel video motorunu genişletir.
- Ses, standart “Extract Audio From Video” seçeneğiyle gelir — Cubase ve Nuendo’nun tek başına açamadığı MKV ve diğer dosyalardan da.
- HDR video normal renklerde (SDR) gösterilir; görsel olarak doğrulandı, renk doğruluğuna dair ölçüme dayalı bir iddiada bulunulmaz.

</details>

## Dublaj için ikinci video penceresi

Cubase ve Nuendo videoyu tek bir Video Player penceresinde gösterir. FrameBridge bunun canlı bir kopyasını ekler: oyuncu Video Player’ı kendi ekranında izler, kopya ise projenizin yanında sizde kalır — HDMI çoklayıcı ya da Blackmagic çıkış kartı gerekmez.

![Video Player’ı oyuncunun ekranına sürükleyin, tam ekran için çift tıklayın, sistem tepsisindeki FrameBridge simgesine tıklayın: kopya sizin ekranınızda açılır](../media/dub-window.gif)

## Desteklenen Cubase ve Nuendo sürümleri

| | Doğrulanmış sürümler |
|---|---|
| **Cubase** | 8.0.10 ve 9.0.0 (LE AI Elements), 10.5.0.68, 11, 12.0.10 / 12.0.30 / 12.0.51 / 12.0.52, 13.0.21 / 13.0.41, 14.0.5 / 14.0.10 / 14.0.20 / 14.0.32 / 14.0.40, 15.0.5 / 15.0.10 / 15.0.21 / 15.0.30, 16.0.5 / 16.0.10 |
| **Nuendo** | 10, 12.0.30 / 12.0.52 / 12.0.70, 13.0.10 / 13.0.50, 14.0.32 / 14.0.40, 15.0.21 / 15.0.30 / 15.0.40 |

Cubase Pro, Artist, Elements, AI ve LE sürümleri de aynı şekilde bulunur. Tam tablo [COMPATIBILITY.txt](../docs/COMPATIBILITY.txt) dosyasındadır (İngilizce). Video kanalındaki küçük resimler tüm doğrulanmış sürümlerde görünür.

<details>
<summary>Diğer sürümler ve güncellemeler</summary>

**Yakın sürümlerin çalışması çok olasıdır.** Video motoru bir ürün kuşağı içinde neredeyse hiç değişmez: örneğin Nuendo 12.0.52 doğrulandıysa, 12.0.20 veya 12.0.70 de büyük olasılıkla çalışır. Yükleyici her kurulumun video motorunu kendisi kontrol eder: uyumlu olan kurulum için önerilir, uyumsuz olan listede yer almaz ve hiçbir şey değiştirilmez. Aynı motor kuşağına sahip daha eski sürümler (örneğin Nuendo 7–9, Cubase 8.5 / 9.5) de uygun olabilir, ancak test edilmemiştir.

**Cubase veya Nuendo güncellemesinden sonra çalışır mı?** FrameBridge, yukarıda listelenen sürümlerle, Cubase 16.0.10 ve Nuendo 15.0.40’a kadar doğrulanmıştır. Yeni bir ana sürüm video motorunu değiştirebilir; bu durumda yükleyici o kurulumu sunmaz ve hiçbir şeyi değiştirmez. Cubase veya Nuendo’yu güncelledikten sonra INSTALL.cmd’yi yeniden çalıştırmanız yeterli. Cubase veya Nuendo’nuzu güncelledikten sonra FrameBridge çalışmayı bırakırsa desteğe yazın.

</details>

## Doğrulanmış medya desteği

**Kapsayıcılar:** MKV / WebM, MOV / MP4, MXF, M2TS / MTS / TS, AVI, MPEG-PS / VOB, WMV ve daha fazlası.

**Video codec’leri:** H.264 (High10, B-kareler, VFR dahil), HEVC Main / Main10, AV1 8/10-bit, VP9, ProRes 422 HQ / 4444 / LT / Proxy, DNxHD / DNxHR, CineForm, XDCAM, XAVC / AVC-Intra, MPEG-2, APV, FFV1 ve daha fazlası.

**Harici altyazılar:** SRT, ASS, SSA, VTT, SMI / SAMI, MicroDVD, TTML, DFXP, IMSC, EBU STL, SCC, DCP XML, PGS / SUP ve VobSub (.idx + .sub çifti). Altyazı dosyasını aynı adla videonun yanına koyun (örneğin `film.mkv` + `film.srt`).

Ağır, gerçek materyallerle test edildi: 8 diyalog kanalı ve çok sayıda eklenti içeren bir projede 4K HDR Blu-ray remux (HEVC, ~25 GB) ve 4K HEVC bir yayın bölümü (~7 GB) — akıcı oynatma ve sarma.

<details>
<summary>Doğrulanmış tüm kapsayıcılar ve codec’ler</summary>

**Kapsayıcılar:** MKV / WebM, MK3D, FLV, F4V, M2TS / MTS / TS, TOD, MOD, EVO, DV, MOV / MP4, M4V, AVI, DivX, MXF, MPEG-PS / VOB, WMV / ASF, WTV / DVR-MS, 3GP / 3G2, RM / RMVB, OGM ve OGV.

**Video codec’leri ve profilleri:** APV, AV1 8-bit, AV1 10-bit, CineForm, DNxHR, FFV1, H.264 Main / High10 / B-frames / VFR, HEVC Main / Main10, HuffYUV, HAP / HAP Q, MPEG-1, DV, MPEG-2, ProRes 422 HQ, ProRes 4444, ProRes Proxy, ProRes LT, Theora, UtVideo, VP8, VP9 10-bit, WMV 7 / 8, WMV 9, VC-1, NotchLC, DNxHD, XDCAM, XAVC / AVC-Intra, DVCPRO HD, DVCPRO50, Avid 1:1, SpeedHQ, Uncompressed v210, QuickTime Animation, PNG, TIFF, MagicYUV, FFVHuff, DivX / MS MPEG-4, H.263, VP9 8-bit, Sorenson Spark, RealVideo, Cinepak, Sorenson Video, Microsoft Video 1, Canopus HQ, Canopus HQX ve Xvid.

PGS/SUP ve VobSub metin tanıma, Windows’ta yüklü OCR dillerini kullanır (genellikle sistem dili ve İngilizce; Windows ayarlarından başka diller eklenebilir). Gerekli dil yoksa altyazıların orijinal görüntüleri gösterilir.

</details>

<details>
<summary>Büyük olasılıkla bunlar da oynar</summary>

**Video codec’leri:** HEVC 4:2:2 / 4:4:4, JPEG 2000, Lagarith, Canopus Lossless, Avid Meridian, SheerVideo, Apple Intermediate, Uncompressed r210 / R10k / 2vuy, VP6, TechSmith / Camtasia, Fraps, CamStudio, Indeo, VVC / H.266

FrameBridge içindeki aynı FFmpeg 9.0.2 ile çözülür. Bu formatlar genellikle açılır ve akıcı da oynayabilir; ancak akıcı oynatma ve sarma yalnızca yukarıdaki formatlar için doğrulanmıştır. 14 günlük iade geçerlidir.

</details>

## Performans

Normal video 1080p’ye kadar çoğu bilgisayarda akıcı oynar. 4K 10-bit (HEVC, AV1) için 2016 veya daha yeni bir ekran kartı daha iyidir: bu tür videoyu kendisi çözer. Dosyanızın bilgisayarınızda yaklaşık ne kadar akıcı oynayacağını yukarıdaki [“Satın almadan önce kontrol edin”](https://framebridge.cc/tr/#check) gösterir. Bilinen sorunlar [READ_ME_FIRST.txt](../docs/READ_ME_FIRST.txt) dosyasında listelenmiştir.

## Kurulum ve geri alma

- Cubase ve Nuendo’yu kapatın ve `INSTALL.cmd`’yi çalıştırın. Kayıtlı kurulumlar otomatik olarak bulunur; bulunamazsa programın EXE dosyasını veya klasörünü seçin.
- `UNINSTALL.cmd`, programın orijinal dosyalarını doğrulanmış bir yedekten geri yükler (bayt bayt). Projelere, tercihlere ve eklentilere dokunulmaz.
- Pakette hiçbir Steinberg dosyası yoktur; yükleyici yalnızca kendi kurulumunuzdaki dosyalarla çalışır.

Ayrıntılı talimatlar [READ_ME_FIRST.txt](../docs/READ_ME_FIRST.txt) ve [README.txt](../docs/README.txt) dosyalarındadır (İngilizce).

## Sürüm dosyası kontrolü

- Güncel sürüm: `FrameBridge Native Video and Subtitles for Cubase and Nuendo Beta v4.zip`
- SHA-256: `44a7d61979b187f3032beeb3bc2e9348bb1427e43183dcd7ed2156423a181623`
- [VirusTotal raporu](https://www.virustotal.com/gui/file/44a7d61979b187f3032beeb3bc2e9348bb1427e43183dcd7ed2156423a181623/detection) (31 Aralık 2026 itibarıyla): 0/60 — Microsoft Defender, ESET, Malwarebytes, Sophos ve Symantec dahil hiçbir motor bir şey bulmadı.
- Yükleyicinin bilgisayarınızda neyi değiştirdiği ve bunu kendiniz nasıl kontrol edeceğiniz: [SECURITY.md](../SECURITY.md)

## FrameBridge’i kim geliştiriyor

Ben Roman Aksonov; dublaj ve seslendirme mühendisiyim, FrameBridge’in de geliştiricisiyim. Onu kendi işim için yaptım: müşterilerden gelen videolar çoğu zaman Cubase’in açmadığı formatlarda, altyazılar ise ayrı dosyalar halinde geliyor; her teslimatı dönüştürmek ya da altyazıyı görüntüye gömmek zaman kaybettiriyor. Sorular ve geri bildirimler doğrudan bana ulaşır: roman@framebridge.cc · stark622@ukr.net.

Ayrıca: [KVR Audio](https://www.kvraudio.com/news/stark622-releases-framebridge-beta-3-for-cubase-and-nuendo-free-demo-now-available-70215) · [Gearspace](https://gearspace.com/threads/framebridge-beta-released-native-video-formats-and-external-subtitles-in-cubase-nuendo.1470656/) · [MultiLingual](https://multilingual.com/framebridge-beta-3-expands-dubbing-localization-workflow/) · [PRONEWS](https://jp.pronews.com/news/202612211011808949.html) · [Noizefield](https://www.noizefield.com/news/framebridge-beta-3-brings-video-subtitles-to-cubase-nuendo)

Dublaj ve seslendirme stüdyoları ile basın, test için tam Beta 4’ü ücretsiz alabilir — şu adrese yazın: roman@framebridge.cc.

[Kayıt stüdyosu portföyü](https://studio-uamax.pages.dev/) · [Yasal bildirim](https://framebridge.cc/tr/legal-notice)

## Fiyat ve destek

**[FrameBridge’i satın al](https://www.creem.io/payment/prod_vhrQNgibUBvDcUt13M0f1)**

**Fiyat:** 29 USD · tek seferlik satın alma, geçerli vergiler hariç

Satın aldıktan sonraki 14 gün içinde stark622@ukr.net adresine yazın. FrameBridge, Cubase veya Nuendo kurulumunuza yüklenmez ya da çalışmazsa ödediğiniz tutarın tamamı iade edilir.

## Lisanslama

FrameBridge ticari bir yazılımdır. Ürüne ait koşullar [END_USER_LICENSE.txt](../docs/END_USER_LICENSE.txt) dosyasındadır. Pakete dahil FFmpeg paylaşımlı kütüphanelerine (LGPL 2.1 veya üstü, kaynak kodu pakette) uygulanan koşullar dahil olmak üzere üçüncü taraf lisans bilgileri [LICENSE_AND_NOTICE.txt](../LICENSE_AND_NOTICE.txt) dosyasındadır.

FrameBridge bağımsız bir yazılımdır; Steinberg ile bağlantılı değildir, Steinberg tarafından desteklenmez veya onaylanmaz. Cubase ve Nuendo, ilgili sahibinin ticari markalarıdır.

**Yasal belgeler (İngilizce; İngilizce sürüm esas alınır):** [Gizlilik Politikası](../docs/PRIVACY_POLICY.md) · [Hizmet Şartları](../docs/TERMS_OF_SERVICE.md)
