# WallpaperEngineForOpenCode — AGENTS.md

> Kök sözleşme: [../AGENTS.md](../AGENTS.md) · OpenCode V2 iç referansı: [../OPENCODE_V2_INTERNALS.md](../OPENCODE_V2_INTERNALS.md)

## Amaç ve Kapsam

`WallpaperEngineForOpenCode`, [elysia395/dsh-wallpaper-engine](https://github.com/elysia395/dsh-wallpaper-engine) projesinin **OpenCode V2** (Desktop Rune GPU + Server + RPC + TUI) karşılığıdır.

- **Kapsam içi:** Canlı WGSL GPU shader'ları (7 adet), yerel resim/video duvar kâğıtları, Steam Wallpaper Engine (`431960`) ve özel klasör taraması, ffmpeg tabanlı akıcı video köprüsü, sıvı cam/okunabilirlik kompozitleme modları, tema takip (dark/light), ayar yield, performans profilleri, preset içe/dışa aktarma (8 hazır preset), tam konum/boyut/döndürme/aynalama/şekil maskesi/renk & optik efekt kontrolleri, Titlebar hızlı kontrol popover'ı, 5 sekmeli ayar stüdyosu ve TUI eşlikçi ekranı.
- **Kapsam dışı:** Ajan aracı (`ctx.tool.transform`) veya sistem promptu (`ctx.session.hook("context")`) ekleme — modele **0 token** yük bindirir. Steam QR giriş/otomatik Workshop indirme (kapsam dışı; mevcut yerel Workshop ve defaultprojects/myprojects klasörleri okunur).

## OpenCode API Uyumluluk Hedefi

- **Server / RPC / TUI:** `@opencode/plugin` `^2.7.0` (`opencode v2.7.0`).
- **Desktop GUI:** Rune GPU + Psychoscript CommonJS, `contract = "1.22"` (Contract `1.22`/`1.23` üzerinde doğrulandı).
- **Plugin ID'leri:**
  - Server / RPC / TUI: `wallpaper-engine-for-opencode` (`src/core/meta.ts`)
  - Desktop `plugin.toml`: `wallpaper-engine-for-opencode` (Desktop yalnızca `[a-z0-9-]` kabul eder; `gui/constants.js` ile tek kaynakta tutulur).

## Dosya Haritası

| Yol | Sorumluluk |
| :--- | :--- |
| `src/core/meta.ts` | Sabitler, eklenti kimlikleri, görünen ad ve Steam/preset tanımları (tek doğruluk kaynağı) |
| `src/core/schema.ts` | Yapılandırma şeması, 7 shader & 8 preset tanımı, normalizasyon, export/import sanitizasyonu |
| `src/core/config-store.ts` | Dinamik veri dizini çözümü, BOM'suz atomik yazım, bozuk JSON kurtarma, bounded LRU `pruneDiskCache` |
| `src/core/scene-pkg.ts` | Aralık okumalı `PKGV/TEX` çıkarıcı, saf TS LZ4 & BC1/BC2/BC3 (DXT1/3/5) kod çözücü, `readImageDimensions` |
| `src/core/wallpaper-scanner.ts` | Steam `libraryfolders.vdf` ve Wallpaper Engine `431960` / özel klasör tarayıcı + yol sınır doğrulaması |
| `src/core/uniforms.ts` | `gui/shaders/wallpaper.wgsl` için 64-float uniform paketleyici ve `needsClock` karar motoru |
| `src/core/rotation.ts` | Sıralı/karışık (tekrarsız) otomatik geçiş seçici |
| `src/core/video-bridge.ts` | `ffmpeg` tespiti, güvenli `spawn` argümanlarıyla tek-slot JPEG kare köprüsü ve stall watchdog |
| `src/core/tui-art.ts` | TUI ana ekran/stüdyo için duyarlı ASCII/Unicode ortam görseli |
| `src/rpc.ts` | `WallpaperRpc` sözleşmesi (saf JSON Schema, sıfır harici bağımlılık) |
| `src/index.ts` | Server parçası: RPC kayıtları ve `/wallpaper-engine` komutu |
| `src/tui.tsx` | TUI eşlikçi: route, keymap komutları, preset seçici, home footer rozeti/banner'ı |
| `gui/plugin.toml` | Desktop manifesti (`contract = "1.22"`, `capabilities = ["shaders", "server-rpc"]`) |
| `gui/shaders/wallpaper.wgsl` | 7 canlı prosedürel shader + çift doku crossfade + bulanıklık + 4 kompozitleme modu |
| `gui/compat.js` | Çalışma zamanı servis/metot özellik tespiti (güncelleme dayanıklılığı) |
| `gui/shader-bridge.js` | Shader/uniform/doku/video yüzeyi yaşam döngüsü ve VRAM temizliği |
| `gui/thumb-cache.js` | Render-saf, max 2 eşzamanlı RPC + 48 öğelik LRU `Images.Load` thumbnail önbelleği |
| `gui/settings-ui.js` | 5 sekmeli yerel Rune ayar stüdyosu (thumbnail'lı kütüphane, hızlı çerçeveleme, 3x3 odak ızgarası, görünüm/cam, performans, preset) |
| `gui/quick-popover.js` | Titlebar hapı ve hızlı kontrol popover'ı |
| `gui/init.js` | Desktop giriş noktası, Store + RPC çift yönlü eşitleme |
| `gui/icons/*.svg` | Temiz tek renk vektör ikonlar (emoji yok) |
| `gui/locales/{en,tr}.json` | İngilizce ve Türkçe arayüz metinleri |

## Veri, İzin ve Güvenlik Modeli

- Sabit kullanıcı yolu içermez; tüm yollar `XDG_DATA_HOME`, `LOCALAPPDATA`, `APPDATA`, `os.homedir()` ve `ProgramFiles` üzerinden çözülür.
- `readAssetBase64` yalnızca taranmış kütüphane ID'lerini kabul eder; ham dosya yolu dışarıdan geçilemez.
- Preset dışa aktarımında yerel klasör yolları (`customFolders`, `importedItems`) otomatik temizlenir.
- `ffmpeg` çalıştırmalarında shell dizesi değil, güvenli argüman dizisi kullanılır.

## Komutlar

```sh
bun install
bunx tsc --noEmit
bun test
npm pack --dry-run
```

## Geri Alma

Yalnızca junction bağlantısını kaldırmak yeterlidir; proje kaynak dosyaları korunur:

```powershell
Remove-Item "$env:USERPROFILE\.config\opencode\plugins\WallpaperEngineForOpenCode"
```

(Windows PowerShell'de `Remove-Item` yalnızca junction bağlantısını kaldırır, hedef klasördeki kaynak koda dokunmaz.)

## Bilinen Riskler / Açık İşler

- Desktop `shaders` ve `server-rpc` yetkileri ilk yüklemede kullanıcı onayı gerektirebilir (`Settings > Extensions > Plugins`); onay mekanizması asla atlatılmaz.
- Steam Wallpaper Engine `scene`/`web` projeleri Rune GPU'da tam Chromium/Scene motoru olmadan doğrudan oynatılamaz; önizleme görselleri (`we-scene-preview`) şeffaf etiketle GPU shader/cam katmanıyla işlenir.
- TUI ortamında yerel GPU arka planı yerine tema uyumlu ASCII/Unicode ortam banner'ı ve durum rozeti kullanılır.
