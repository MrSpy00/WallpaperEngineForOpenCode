<div align="center">

# WallpaperEngineForOpenCode

**OpenCode V2 için 0 token yüküyle çalışan GPU hızlandırmalı duvar kâğıdı, canlı WGSL shader, sıvı cam, Steam Wallpaper Engine (`431960`) çıkarıcı ve TUI eşlikçi eklentisi**  
**Zero-token GPU-accelerated wallpapers, live WGSL shaders, liquid glass, Steam Wallpaper Engine (`431960`) extractor, and TUI companion for OpenCode V2**

[![Version](https://img.shields.io/badge/Version-v0.0.1-F59E0B?style=for-the-badge)](https://github.com/MrSpy00/WallpaperEngineForOpenCode/releases/tag/v0.0.1)
[![License](https://img.shields.io/badge/License-MIT-black?style=for-the-badge)](LICENSE)
[![OpenCode](https://img.shields.io/badge/OpenCode-V2.7.0%2B-7C3AED?style=for-the-badge)](https://opencode.ai/docs/)
[![Contract](https://img.shields.io/badge/Desktop%20Contract-1.22%2B-0EA5E9?style=for-the-badge)](gui/plugin.toml)
[![WGSL](https://img.shields.io/badge/Shaders-7%20WGSL-10B981?style=for-the-badge)](gui/shaders/wallpaper.wgsl)
[![LLM Tokens](https://img.shields.io/badge/LLM%20Overhead-0%20Tokens-22C55E?style=for-the-badge)](#turkce)
[![aegisSoft](https://img.shields.io/badge/aegisSoft-aegissoft.com.tr-E11D48?style=for-the-badge)](https://aegissoft.com.tr)

<br />

<a href="#turkce"><img src="assets/flag_tr.svg" alt="Türkçe" width="22" height="15" valign="middle" /> <strong>Türkçe</strong></a>
&nbsp;&nbsp;•&nbsp;&nbsp;
<a href="#english"><img src="assets/flag_gb.svg" alt="English" width="22" height="15" valign="middle" /> <strong>English</strong></a>

</div>

---

<a id="turkce"></a>
## <img src="assets/flag_tr.svg" alt="Türkçe" width="28" height="19" valign="middle" /> Türkçe

### Wallpaper Engine For OpenCode Nedir?

**Wallpaper Engine For OpenCode**, OpenCode V2 Desktop (**Rune GPU**) ve TUI için sıfır harici bağımlılıkla geliştirilmiş çok parçalı bir eklentidir (`server` + `rpc` + `tui` + `gui-experimental`). Yapay zeka ajanına hiçbir araç (`tool`) veya sistem promptu eklemediği için **0 LLM token maliyeti** ile çalışır.

### Öne Çıkan Özellikler

- **7 canlı WGSL GPU shader:** `Aurora`, `Nebula`, `Matrix`, `Silk`, `Synthwave`, `Bokeh`, `Breathing Mesh` — izotropik kare-piksel uzayında yatay, dikey (`1080x1920`), ultra geniş (`3440x1440`) ve HiDPI (`2560x1600 @ 1.5x`) monitörlerde bozulmadan çalışır.
- **Gerçek Steam Wallpaper Engine (`431960`) entegrasyonu:**
  - `HKCU\Software\Valve\Steam\SteamPath` + `libraryfolders.vdf` üzerinden tüm Steam kütüphanelerini otomatik bulur.
  - **`scene.pkg` tam çözünürlük çıkarıcı** (`src/core/scene-pkg.ts`): Kare `preview.jpg` yerine arşiv içindeki gerçek 1080p/1440p/4K arka plan dokusunu çıkarır (`PKGV0001..PKGV0024+`, `TEXV0005`, `TEXI0001`, `TEXB0001..0004`). Gömülü **JPEG / PNG / WebP**, LZ4 sıkıştırmalı **RGBA8888** ve **BC1 (DXT1) / BC2 (DXT3) / BC3 (DXT5)** formatlarını saf TypeScript ile çözer; çıkarılan görselin piksel alanı `preview.jpg`'den küçükse daha yüksek çözünürlüklü olanı korur.
  - **Canlı video akışı (`we-video` / `video`):** `ffmpeg` varsa tek-slot sınırlı MJPEG tamponu, uzun kenar ölçekleme, çift piksel yuvarlaması, JPEG `SOF` boyut okuyucu ve `clock: true` ile dikey/yatay/4K videoları akıcı oynatır. `ffmpeg` yoksa otomatik olarak önizleme görseline düşer.
- **Sıvı cam, 4 kompozitleme modu ve 2 halkalı 13-tap Gaussian blur:** `smart-glass`, `adaptive-readability`, `chroma-key`, `soft-blend` — `blur: 0` iken tek keskin örnekleme, blur açıkken pürüzsüz 2 halkalı Gaussian kernel.
- **5 sekmeli ayar stüdyosu + sağ üst hızlı kontrol paneli:**
  - **Kütüphane:** Tembel (lazy) 56×34 px thumbnail önizlemeleri (en fazla 2 eşzamanlı RPC, 48 öğelik LRU `Images.Load`), sürükle-bırak içe aktarma, URL ekleme, arama/filtre/sıralama, kompakt **Hızlı Çerçeveleme** şeridi ve çerçeve/blur uyarı şeridi + tek-tık **`Tam Ekran Net`**.
  - **Görünüm & Cam:** Hedef bölge (`window`, `content-and-sidebar`, `content`, `sidebar`, `timeline`), opaklık, blur, metin koruması, scrim/tint renk seçicileri, cam speküler, Settings Yield, koyu/açık tema takibi ve shader renk/karmaşıklık ayarları.
  - **Konum, Şekil & Efekt:** `fill`/`fit`/`stretch`/`tile`/`center`, etkileşimli **3x3 Odak Izgarası**, WYSIWYG `X`/`Y` kaydırma ve ince kaydırma butonları (`-10%`, `-2%`, `0%`, `+2%`, `+10%`), hızlı yakınlaştırma (`0.75x..3x`), en-boy ölçeği, döndürme + hızlı açılar, ayna, maske şekilleri (`rounded`/`squircle`/`ellipse`/`diamond`/`band`), çerçeve parlaması, gama, sıcaklık, vinyet, kromatik aberasyon, film grain ve CRT scanline.
  - **Performans:** Odak/gizleme/reduced-motion duraklatması, statik görsellerde `clock: false` (0 idle GPU), video FPS/genişlik, `maxImageDimension` (`1280..3840`), otomatik döndürme, Titlebar stili ve canlı teşhis bilgisi.
  - **Preset & Yedek:** 8 hazır preset, özel preset kaydet/sil, yerel yol içermeyen güvenli JSON içe/dışa aktarma.
- **Optimize RAM / Disk / Watchdog koruması:**
  - `Images.Load("data:...", { maxSize })` ile Rust arka plan decode (0 ms JS döngüsü — 250 ms watchdog donmasını önler).
  - Video kareleri için `task.wait()` tabanlı parçalı `base64ToBytesAsync()`.
  - `scene.pkg` için `fs.openSync` / `fs.readSync` aralık okuma (100–256 MB arşivlerde ~1–4 MB tepe RAM).
  - `pruneDiskCache()` ile otomatik **48 MiB / 300 dosya** LRU disk sınırı.
  - Önceden ayrılmış `uniformBufMain` / `uniformBufSidebar` dizileri (slider sürüklemesinde 0 GC dizi ayırması).
- **TUI eşlikçi:** `/wallpaper-studio` ASCII/Unicode önizleme ekranı, `/wallpaper-next`, `/wallpaper-toggle`, `/wallpaper-preset` ve opsiyonel home footer rozeti/banner'ı.

### Gereksinimler

- **OpenCode V2** (`v2.7.0`+)
- **OpenCode Desktop** (`Contract 1.22`+) — GPU duvar kâğıdı ve WGSL shader'lar için
- **Bun** (`>= 1.2`) — bağımlılık ve testler için
- *İsteğe bağlı:* **`ffmpeg`** (`PATH` üzerinde) — canlı video akışı, thumbnail küçültme ve DXT/LZ4 RGBA sıkıştırma için

### Kurulum (Manuel)

```bash
git clone https://github.com/MrSpy00/WallpaperEngineForOpenCode.git
cd WallpaperEngineForOpenCode
bun install
```

OpenCode yerel plugin klasörüne bağlantı oluşturun (kopyalamak yerine tek doğruluk kaynağı):

- **Windows (PowerShell):**
  ```powershell
  $target = "$env:USERPROFILE\.config\opencode\plugins\WallpaperEngineForOpenCode"
  New-Item -ItemType Directory -Force -Path (Split-Path $target) | Out-Null
  New-Item -ItemType Junction -Path $target -Target (Get-Location).Path
  ```
- **macOS / Linux:**
  ```bash
  mkdir -p "${XDG_CONFIG_HOME:-$HOME/.config}/opencode/plugins"
  ln -s "$(pwd)" "${XDG_CONFIG_HOME:-$HOME/.config}/opencode/plugins/WallpaperEngineForOpenCode"
  ```

Doğrulayın:

```bash
opencode plugin list
opencode api GET /api/plugin
```

OpenCode Desktop ilk açılışta `shaders` ve `server-rpc` yetkilerini sorarsa **Settings > Extensions > Plugins** üzerinden onaylayın.

### Diğer Ajanlar İçin Kurulum Promptu (Kopyala-Yapıştır)

```text
OpenCode V2 için `WallpaperEngineForOpenCode` eklentisini güvenli ve idempotent şekilde kur:
1. Ortamı tespit et (`opencode --version`, `bun --version`, `ffmpeg -version`, `opencode debug paths config`). Sabit mutlak kullanıcı yolu yazma; tüm yolları `$HOME` / `$env:USERPROFILE` / `opencode debug paths config` üzerinden çöz.
2. Depo yoksa `https://github.com/MrSpy00/WallpaperEngineForOpenCode.git` adresini kullanıcının uygun proje dizinine klonla, içinde `bun install`, `bunx tsc --noEmit` ve `bun test` çalıştır.
3. Eklentiyi `<opencode-config>/plugins/WallpaperEngineForOpenCode` konumuna dizin junction (Windows) veya symlink (macOS/Linux) olarak bağla. Mevcut bir bağlantı zaten aynı hedefi gösteriyorsa değiştirme (idempotent). Küresel `opencode.json` dosyasını değiştirmek gerekirse önce zaman damgalı `.bak-*` yedeği al ve BOM'suz UTF-8 yaz.
4. `opencode plugin list` ve `opencode api GET /api/plugin` çıktılarını kontrol ederek `wallpaper-engine-for-opencode` eklentisinin `active` ve `features: { server: true, tui: true, rpc: true, gui: true }` olduğunu doğrula.
5. OpenCode Desktop'ın `shaders` ve `server-rpc` güven onayını asla atlama; kullanıcıya Settings > Extensions > Plugins üzerinden onaylaması gerektiğini bildir.
6. Geçici dosya/probe bırakma. Sonunda kurulan yol, doğrulama komutları, sonuçlar ve geri alma komutunu raporla.
```

### TUI ve Komut Referansı

| Komut | Açıklama |
| :--- | :--- |
| `/wallpaper-engine` | Sunucu durumunu gösterir veya yönetim alt komutlarını çalıştırır |
| `/wallpaper-engine toggle \| on \| off \| pause \| resume \| next \| scan` | Hızlı kontrol ve kütüphane tarama |
| `/wallpaper-engine shader <id>` | Yerleşik WGSL shader seçer (`aurora`, `nebula`, `matrix`, `silk`, `synthwave`, `bokeh`, `breathing-mesh`) |
| `/wallpaper-engine preset <id>` | Hazır veya özel preset uygular |
| `/wallpaper-studio` | TUI stüdyo ekranını açar |
| `/wallpaper-next` | Sıradaki duvar kâğıdına geçer |
| `/wallpaper-toggle` | Duvar kâğıdını açar/kapatır |
| `/wallpaper-preset` | Preset seçici diyalogunu açar |

### Güvenlik ve Gizlilik

- Harici telemetri, analitik veya gizli ağ isteği yoktur.
- `plugin.toml` yalnızca `["shaders", "server-rpc"]` yetkilerini ister.
- `readAssetBase64` / `readVideoFrame` yalnızca taranmış kütüphane ID'lerini kabul eder; `isPathWithinAllowedRoots` (`realpathSync`) ile path traversal ve symlink kaçışı engellenir.
- `ffmpeg` shell dizesi yerine doğrudan argüman dizisiyle başlatılır.
- Dışa aktarılan preset JSON dosyalarından yerel klasör yolları otomatik temizlenir.
- Tüm veriler çalışma zamanında `XDG_DATA_HOME` / `LOCALAPPDATA` / `os.homedir()` üzerinden çözülür; hiçbir kişisel yol koda gömülmez.

### Geri Alma

Yalnızca junction bağlantısını kaldırmak yeterlidir; proje kaynak dosyaları korunur:

```powershell
Remove-Item "$env:USERPROFILE\.config\opencode\plugins\WallpaperEngineForOpenCode"
```

macOS / Linux:

```bash
rm "${XDG_CONFIG_HOME:-$HOME/.config}/opencode/plugins/WallpaperEngineForOpenCode"
```

İsteğe bağlı olarak eklentinin önbellek ve ayar dizinini de kaldırabilirsiniz (`%LOCALAPPDATA%\opencode\WallpaperEngineForOpenCode\` veya `$XDG_DATA_HOME/opencode/WallpaperEngineForOpenCode/`).

### Geliştirme & Test

```bash
bun install
bunx tsc --noEmit
bun test
npm pack --dry-run
```

---

<a id="english"></a>
## <img src="assets/flag_gb.svg" alt="English" width="28" height="19" valign="middle" /> English

### What is Wallpaper Engine For OpenCode?

**Wallpaper Engine For OpenCode** is a multi-part OpenCode V2 plugin (`server` + `rpc` + `tui` + `gui-experimental`) delivering GPU-accelerated wallpapers, live WGSL shaders, liquid glass compositing, full-resolution Steam Wallpaper Engine (`431960`) extraction, and a TUI companion with **zero LLM token overhead** and zero external runtime dependencies.

### Features

- **7 live WGSL GPU shaders:** `Aurora`, `Nebula`, `Matrix`, `Silk`, `Synthwave`, `Bokeh`, `Breathing Mesh` — rendered in isotropic square-pixel coordinates across landscape, portrait (`1080x1920`), ultrawide (`3440x1440`), and HiDPI (`2560x1600 @ 1.5x`) displays.
- **Steam Wallpaper Engine (`431960`) integration:**
  - Automatically discovers Steam libraries via `HKCU\Software\Valve\Steam\SteamPath` (Windows) and `libraryfolders.vdf`.
  - **Full-resolution `scene.pkg` extractor** (`src/core/scene-pkg.ts`): Parses `PKGV0001..PKGV0024+` and `TEXV0005` / `TEXI0001` / `TEXB0001..0004`, extracting embedded **JPEG / PNG / WebP**, LZ4 **RGBA8888**, and **BC1 (DXT1) / BC2 (DXT3) / BC3 (DXT5)** textures in pure TypeScript — never downgrading below `preview.jpg`'s resolution.
  - **Live video streaming (`we-video` / `video`):** Single-slot bounded `ffmpeg` MJPEG bridge with longest-side scaling, even pixel rounding, JPEG `SOF` dimension parsing, `clock: true`, and automatic preview fallback if `ffmpeg` is absent.
- **Liquid glass & 2-ring 13-tap Gaussian blur:** `smart-glass`, `adaptive-readability`, `chroma-key`, `soft-blend` — single sharp tap when `blur: 0`, smooth 2-ring Gaussian when blurred.
- **5-tab Settings Studio & native `Wallpaper` titlebar popover:**
  - **Library:** Lazy 56×34 px thumbnails (max 2 concurrent RPCs, 48-entry LRU `Images.Load`), drag-and-drop import, URL items, search/filter/sort, compact **Quick Framing** bar, and active framing/blur warning strip with 1-click **`Full Sharp`**.
  - **Appearance & Glass:** Region targeting, opacity, blur, text protection, scrim/tint pickers, glass specular, Settings Yield, dark/light theme follow, and shader palette/complexity.
  - **Position, Shape & FX:** `fill`/`fit`/`stretch`/`tile`/`center`, interactive **3x3 Focus Grid**, WYSIWYG `X`/`Y` panning + fine nudge buttons, quick zoom chips, aspect scale, rotation, flip, mask shapes, border glow, gamma, temperature, vignette, chromatic aberration, film grain, and CRT scanlines.
  - **Performance:** Blur/hidden/reduced-motion pause, `clock: false` idle static images, video FPS/width, `maxImageDimension` (`1280..3840`), auto-rotation, titlebar pill style, and diagnostics.
  - **Presets & Backup:** 8 built-in presets, custom preset CRUD, and path-sanitized JSON import/export.
- **Engineered for speed, low RAM & bounded disk:**
  - Off-thread Rust `Images.Load("data:...", { maxSize })` decoding (0 ms JS loop — prevents the 250 ms watchdog fault).
  - Cooperative `task.wait()` chunked `base64ToBytesAsync()` for video frames.
  - Range-read `scene.pkg` extraction via `fs.openSync`/`fs.readSync` (~1–4 MB peak RAM even on 100–256 MB archives).
  - Automatic LRU `pruneDiskCache()` capped at **48 MiB / 300 files**.
  - Preallocated `uniformBufMain` / `uniformBufSidebar` arrays (0 GC array allocations during slider drags).

### Agent Setup Prompt (Copy-Paste)

```text
Install and verify `WallpaperEngineForOpenCode` for OpenCode V2 safely and idempotently:
1. Detect the environment (`opencode --version`, `bun --version`, `ffmpeg -version`, `opencode debug paths config`). Never hardcode user paths; resolve everything via `$HOME` / `$env:USERPROFILE` / `opencode debug paths config`.
2. Clone `https://github.com/MrSpy00/WallpaperEngineForOpenCode.git` into the user's preferred plugins/projects folder (if not already present), then run `bun install`, `bunx tsc --noEmit`, and `bun test`.
3. Link the repo to `<opencode-config>/plugins/WallpaperEngineForOpenCode` using a directory junction (Windows) or symlink (macOS/Linux). Leave existing matching links untouched (idempotent). If editing global `opencode.json`, back it up with a timestamped `.bak-*` file first and write UTF-8 without BOM.
4. Verify with `opencode plugin list` and `opencode api GET /api/plugin` that `wallpaper-engine-for-opencode` is `active` with `features: { server: true, tui: true, rpc: true, gui: true }`.
5. Never bypass OpenCode Desktop's `shaders` and `server-rpc` trust prompt; tell the user to approve it under Settings > Extensions > Plugins.
6. Leave no temporary probes/leftovers. Report installed path, verification outputs, and rollback command.
```

### Project Structure

```text
WallpaperEngineForOpenCode/
├── assets/                  # Bilingual README SVG flags
├── docs/                    # Design, plan, and verification logs
├── gui/                     # OpenCode Desktop Rune GPU plugin (Contract 1.22+)
│   ├── icons/               # Monochrome vector icons (no emojis)
│   ├── locales/             # en.json & tr.json (100% key parity)
│   ├── shaders/             # wallpaper.wgsl (7 shaders + 13-tap Gaussian + masks)
│   ├── compat.js            # Feature detection & cooperative task timers
│   ├── constants.js         # Parity defaults, 64-float packer, async base64
│   ├── init.js              # Desktop entry, native AddTitlebarItem, RPC sync
│   ├── plugin.toml          # Manifest (shaders, server-rpc)
│   ├── quick-popover.js     # Titlebar quick-control popover card
│   ├── settings-ui.js       # 5-tab Studio + 3x3 Focus Grid + lazy thumbnails
│   ├── shader-bridge.js     # Shader/texture/video lifecycle & VRAM cleanup
│   └── thumb-cache.js       # Deferred-pump LRU thumbnail cache
├── src/
│   ├── core/                # Pure, testable engine modules
│   │   ├── config-store.ts  # Atomic BOM-free JSON + bounded LRU disk pruner
│   │   ├── meta.ts          # Single source of truth for IDs, names & constants
│   │   ├── rotation.ts      # Sequential & no-repeat shuffle rotation
│   │   ├── scene-pkg.ts     # Range-read PKGV/TEX + LZ4 + DXT1/3/5 extractor
│   │   ├── schema.ts        # Schema, 7 shaders, 8 presets, sanitization
│   │   ├── service.ts       # High-level service & allowed-root security
│   │   ├── tui-art.ts       # Responsive ASCII/Unicode shader banners
│   │   ├── uniforms.ts      # 64-float uniform packer (parity with gui/)
│   │   ├── video-bridge.ts  # Bounded ffmpeg MJPEG bridge + JPEG SOF reader
│   │   └── wallpaper-scanner.ts # Steam registry/VDF + 431960 + custom folders
│   ├── index.ts             # Server plugin (RPC + /wallpaper-engine command)
│   ├── rpc.ts               # Pure JSON Schema RPC contract
│   └── tui.tsx              # TUI companion route, commands & footer slot
├── test/                    # Unit & Contract 1.22/1.23 simulation tests
├── CHANGELOG.md
├── LICENSE
├── package.json
└── tsconfig.json
```

### Rollback

Removing only the junction/symlink disables the plugin while preserving your source files:

```powershell
Remove-Item "$env:USERPROFILE\.config\opencode\plugins\WallpaperEngineForOpenCode"
```

### Contact & License

- **Author:** mrSpy / [aegisSoft](https://aegissoft.com.tr)
- **Issues:** [GitHub Issues](https://github.com/MrSpy00/WallpaperEngineForOpenCode/issues)
- **Releases:** [v0.0.1](https://github.com/MrSpy00/WallpaperEngineForOpenCode/releases/tag/v0.0.1)
- **License:** [MIT](LICENSE)
