# Test ve Doğrulama Kayıtları — `WallpaperEngineForOpenCode`

## Ortam

- Doğrulama tarihi: 2026-12-29
- OpenCode CLI/Server: `opencode v2.7.0`
- OpenCode Desktop: `ai.opencode.desktop` (`channel: stable`, `wgpu; Dx12`, NVIDIA GeForce RTX 5070 Ti Laptop GPU)
- Paket: `@opencode/plugin@2.7.0`, `typescript@5.9.3`, `bun@1.4.5`
- Sistem araçları: `ffmpeg` (PATH üzerinde aktif), Steam (`<steam-root-1>`, `<steam-root-2>`)

## Otomatik Test ve Statik Denetim

| Komut | Çıkış Kodu | Sonuç |
| :--- | :--- | :--- |
| `bun install` | `0` | 219 paket yüklendi, `bun.lock` oluşturuldu |
| `bunx tsc --noEmit` | `0` | 0 hata |
| `bun test` | `0` | **29/29 geçti** (208 `expect()`, 8 test dosyası) |
| `npm pack --dry-run` | `0` | 33 dosya, 53.5 kB sıkıştırılmış / 213.5 kB açık |
| Statik yol/sır taraması (`rg`) | `0` | Temiz (`CLEAN: no hardcoded user paths or secrets`) |

### Test Paketleri

- `test/schema.test.ts` — varsayılanlar, clamp, migrasyon, preset export/import sanitizasyonu (PASS)
- `test/config-store.test.ts` — BOM'suz atomik yazım, bozuk JSON kurtarma, preset CRUD (PASS)
- `test/scanner.test.ts` — Steam VDF, WE `431960` (video/scene/bozuk JSON), özel klasör, path traversal/null byte engeli (PASS)
- `test/uniforms.test.ts` — hex parse, 64-float düzen, settings yield, `needsClock` idle kuralları (PASS)
- `test/rotation.test.ts` — sıralı/karışık (tekrarsız), gizli dışlama, boş liste güvenliği (PASS)
- `test/tui-art.test.ts` — genişlik sınırlama ve 7 shader ASCII/Unicode stili (PASS)
- `test/server-adapter.test.ts` — RPC handler'ları, ID güvenliği, yerel import/silme ve **undefined-free JSON çıktısı regresyon testi** (PASS)
- `test/gui-sanity.test.ts` — `plugin.toml` Contract 1.22 kuralları, 6 GUI JS dosyasında `node --check`, `en.json`/`tr.json` anahtar eşitliği, 8 SVG ikonu, `wallpaper.wgsl` < 64 KiB & prelude kontrolü ve **Contract 1.22/1.23 prop/API invariants** (PASS)

## İkinci Tur Denetim & Düzeltmeler

- `App.Route().path` → `App.Route().kind === "settings"` (`gui/shader-bridge.js`)
- `Theme.Resolve("text-accent")` kaldırıldı, yalnızca `"accent"` kullanıldı (`gui/shader-bridge.js`)
- `ctx.AddTitlebarItem({ render })` → `ctx.AddSlot({ id: "titlebar-pill", at: "titlebar.end", render })` + `Popover.Toggle({ anchorKey: "wp-pill" })` (`gui/init.js`)
- `Toast.Show` için yalnızca geçerli `ToastVariant` (`default|success|error|loading`) haritalaması (`gui/init.js`)
- Tüm `ui.field` bileşenleri `ctx.CreateEditor("")` ile yerel host editörlerine bağlandı ve `editorsVersion()` `view.Memo` anahtarına eklendi (`gui/init.js`, `gui/settings-ui.js`)
- `ui.tabs` ve `ui.segmented` öğeleri `{ id, label }` biçimine çevrildi; `ui.segmented`'a `showLabels: true` eklendi (`gui/settings-ui.js`)
- Geçersiz `ButtonVariant` `"default"` → `"neutral"` / `"danger"` / `"outline"` / `"ghost"`, `"text-danger"` → `"status-danger"` (`gui/settings-ui.js`, `gui/quick-popover.js`)
- Eklenen kontroller: sürükle-bırak (`onFileDrop`) dosya içe aktarma, içe aktarılan/URL öğe silme, tint/scrim renk paleti + hex editörü, `settingsYieldFactor` & `crossfadeMs` slider'ları, koyu/açık tema takip ataması, `maxImageDimension` & `videoMaxWidth`, TUI banner/badge anahtarları, popover'da `Random` butonu ve `Workspace.SaveFileAsAsync` ile preset dosyaya kaydetme.

## Canlı Host Doğrulaması (`opencode v2.7.0`)

- **Kurulum:** `%USERPROFILE%\.config\opencode\plugins\WallpaperEngineForOpenCode` -> `<repo-root>` dizin junction'ı (`opencode.json` değiştirilmedi; alınan geçici yedek SHA-256 doğrulamasından sonra temizlendi).
- **`opencode plugin list`:** `wallpaper-engine-for-opencode | local` aktif.
- **`opencode api GET /api/plugin`:** `status: "active"`, `features: { server: true, tui: true, rpc: true, gui: true }`.
- **`opencode api GET /api/command`:** `wallpaper-engine` komutu kayıtlı.
- **Canlı RPC testleri (`{"input":{...}}` → `{"output":{...}}`):**
  - `scanLibrary`: **236 gerçek duvar kâğıdı** (`7` GPU shader, `30` Steam WE video, `199` Steam WE scene/web önizleme) — Steam kökleri: `<steam-root-1>`, `<steam-root-2>`.
  - `getState`: `enabled=true`, `steamFound=true`, `steamRoots=2`, `ffmpeg=true`, `total=236`.
  - `updateSettings` gidiş-dönüş testi: `opacity` `0.36` → `0.42` → `0.36` (`PASS`).
  - `listWallpapers`: `count=236`.
  - `readAssetBase64` (`we-ws:1081733658`, `preview: true`): `ok=true`, `mime=image/jpeg`, `bytes=25914`.
  - `selectWallpaper`: `shader:matrix` → `shader:aurora` (`ok=true`).
  - `readVideoFrame` (`we-ws:1106929017 | Computer Pixel Art`): `pending=true` → 2 sn sonra `seq=19`, `mime=image/jpeg`, `b64Len=46876` → `stopVideo` `ok=true`.
  - `exportPreset`: `ok=true`, `wallpaper-engine-for-opencode-preset` zarfı doğrulandı.
- **Doğrulama sırasında yakalanıp düzeltilen gerçek hatalar:**
  1. HTTP RPC kabuğu `{"input":{...}}` → `{"output":{...}}` biçiminde çalışıyor (`gui/init.js`, `gui/shader-bridge.js`, `src/tui.tsx` ve `OPENCODE_V2_INTERNALS.md` güncellendi).
  2. Windows'ta Steam yolu `HKCU\Software\Valve\Steam\SteamPath` üzerinden dinamik çözülmeli (`src/core/wallpaper-scanner.ts` güncellendi).
  3. RPC çıktı doğrulayıcısı açık `undefined` özelliklerini `rpc.invalid_output` ile reddediyor (`src/core/wallpaper-scanner.ts` ve `src/index.ts` `toJson()` temizleyicisi eklendi; düzeltme sonrası 0 hata).

## OpenCode Desktop Doğrulaması

- İlk tur: `opencode-desktop.exe --plugin-dir ...\gui` (`PID 52244`, RTX 5070 Ti DX12) 8+ sn kararlı, 0 JS / 0 WGSL hatası.
- İkinci tur (tüm API düzeltmeleri sonrası): `opencode-desktop.exe --plugin-dir ...\gui` (`PID 25108`, RTX 5070 Ti DX12) 8+ sn kararlı; `stderr` çıktısında `WallpaperEngineForOpenCode` veya `wallpaper.wgsl` kaynaklı **0 JS / 0 WGSL / 0 Naga / 0 DX12 / 0 prop uyarısı veya hatası** görüldü.

## Üçüncü Tur Kök Neden Düzeltmeleri & Kapsamlı Özelleştirme (2026-12-29)

1. **Ayarlar sayfası betik hatası düzeltildi (`gui/settings-ui.js`):**
   - `weight: isActive ? "semibold" : "normal"` → geçerli Contract `1.22`/`1.23` `FontWeight` değeri `"regular"` olarak düzeltildi (eski değer `surfaces::note_error()` tetikleyip tüm ayarlar sayfasını hata kartına düşürüyordu).
   - Tüm `ui.slider`, `ui.switch`, `ui.select`, `ui.field`, `ui.segmented`, `ui.tabs`, `ui.settingsList` bileşenlerine benzersiz `key` eklendi; kütüphane 15 öğe/sayfa sayfalama ve `Object.freeze` paylaşılan stil nesneleriyle optimize edildi.
2. **Sağ üst `wp` butonu ve anlık donma/kasma düzeltildi (`gui/quick-popover.js`, `gui/init.js`, `gui/compat.js`, `gui/shader-bridge.js`):**
   - Desktop'ın `popover_view_impl` kodu popover içeriğini kart çerçevesiyle sarmalamıyor; `quick-popover.js` köküne açık `w: 324`, `fill: "surface-1"`, `border: "border-weak"`, `radius: 10`, `shadow: "floating"` eklendi (önceden görünmez/çökmüş popover + tam pencere scrim tıklamaları yutup donma hissi yaratıyordu).
   - Titlebar `wp` butonuna `menuTrigger: true` ve `pressed: open` eklendi; `view.Memo` sürümü `state.revision`'dan ayrıştırıldı.
   - Canlı slider sürüklemesinde SQLite/RPC/timer tetiklemeyen `liveDragOnly` (`bridge.updateUniformsOnly`) hızlı yolu eklendi.
   - Çıplak `setInterval`/`setTimeout` çağrıları `task.delay` / `task.spawn`+`task.wait`+`task.cancel` tabanlı kooperatif yardımcılara (`gui/compat.js`) taşındı.
3. **Kapsamlı marka & ayar genişletmesi:**
   - Tüm kullanıcı arayüzü, preset adları, TUI ve manifest metinlerinde **`aegis`** tam küçük harf standardına geçirildi.
   - Yeni **Konum, Şekil & Efekt (`geometry`)** sekmesi ve **uniform slot `39..59`** (TS ↔ CJS ↔ WGSL birebir eş): `fit: "center"`, `anchor` (9 nokta), `zoom` (`0.25x–4.0x`), `aspectScaleX/Y`, `panX/Y` (`-100%..+100%`), `rotationDeg` (`-180°..+180°` + hızlı açılar), `flipX/Y`, `maskShape` (`none|rounded|squircle|ellipse|diamond|band`), `maskRadius`, `maskSoftness`, `maskInset`, `frameBorderGlow`, `glassSpecular`, `gamma`, `temperature`, `vignetteRadius`, `vignetteSoftness`, `chromaticAberration`, `shaderComplexity`, `shaderColorMode` (`theme|custom` + birincil/ikincil renk), `ui.titlebarPillStyle` (`compact|icon|status`), 8 hazır preset ve bölüm bazlı sıfırlama.
4. **Doğrulama kanıtları (3. tur):**
   - `bunx tsc --noEmit`: çıkış `0`.
   - `bun test`: **31/31 geçti** (528 `expect()`, 8 dosya) — sahte `@opencode/plugin` + `@opencode/ui` ile tüm 5 ayar sekmesi, `titlebar-pill` tıklaması (`Popover.Toggle`), `quickPopover` kartı ve TS/CJS 64-float uniform eşliği dahil.
   - `npm pack --dry-run`: çıkış `0` (33 dosya, 65.4 kB sıkıştırılmış / 264.8 kB açık).
   - Canlı RPC (`opencode v2.7.0`): `wallpaper-engine-for-opencode` `active`, `getState` (`presets=8`), `updateSettings` yeni alan gidiş-dönüşü ve geri yükleme başarılı, `scanLibrary` `count=236`.
   - Statik marka taraması (`\b(Aegis|AEGIS)\b`): 0 eşleşme.

## Dördüncü Tur Kök Neden Düzeltmeleri (2026-12-29)

1. **Steam WE duvar kâğıtları görünmüyordu / `"Server RPC offline"` uyarısı (`gui/compat.js`, `gui/init.js`, `gui/shader-bridge.js`):**
   - `anomalyco/opencode` `plugin_host/services/net/response.rs` doğrulaması: `Server.RpcAsync` yanıtı `res.body` değil **`ServerResponse { ok, status, json, text, error }`** döndürüyor.
   - `unwrapRpcResponse(res)` eklendi (`res.json`, `JSON.parse(res.text)`, `res.body`, `.output`), `state.lastRpcError` izlendi, status `0`/`404` için `{ server: "local" }` ile tek seferlik yeniden deneme ve ilk yüklemede otomatik `scanLibrary` tetiklemesi eklendi.
   - Hata mesajları sabit İngilizce dizeden `errors.rpcOffline` (TR/EN) çevirisine ve gerçek hata detayına bağlandı; Diagnostik RPC satırı son hatayı gösteriyor.
2. **Sağ üst `wp` butonu tepkisizdi (`gui/init.js`, `gui/quick-popover.js`):**
   - Özel `AddSlot("titlebar.end")` butonu yerine Desktop'ın yerel **`ctx.AddTitlebarItem({ id: "wp", alwaysInTitlebar: true, show, run })`** API'sine geçildi; `anchorKey`/`triggerKey` olarak host'un ürettiği `"plugin-titlebar-wallpaper-engine-for-opencode.wp"` kullanıldı (`Popover.Open` ve `Layout.OpenSettings` geri dönüşlü) ve açıklayıcı `pill.tooltip` eklendi.
   - `quick-popover.js` kökü `ui.frame` yerine resmî popover kartlarıyla uyumlu `ui.col` (`role: "dialog"`, `w: 324`, `fill: "surface-1"`, `shadow: "floating"`) olarak güncellendi.
3. **Yatay, dikey (`1080x1920`) ve HiDPI (`2560x1600 @ 1.5x`) monitörlerde akıllı boyutlandırma (`gui/shaders/wallpaper.wgsl`):**
   - `awe_vp_size()` ile fiziksel `u_rune.pixel_size` (fallback `u_rune.size`) ve `dpr = max(u_rune.scale, 1.0)` kullanıldı.
   - `awe_transform_tex_uv()` içinde `fill`, `fit`, `stretch`, `tile` ve `center` modları, 9 nokta `anchor`, döndürme, ayna ve en-boy ölçeği izotropik kare-piksel uzayına alındı (döndürmede kayma ve dikey monitörde esneme bitti).
   - 7 prosedürel shader (`awe_iso_transform`), maske SDF şekilleri ve `blur_px`/CRT/grain DPR duyarlı hâle getirildi.
4. **Dördüncü tur doğrulama kanıtları:**
   - `bunx tsc --noEmit`: çıkış `0`.
   - `bun test`: **32/32 geçti** (549 `expect()`, 8 dosya, 387 ms) — `compat.unwrapRpcResponse`, yerel `ctx.AddTitlebarItem` (`plugin-titlebar-wallpaper-engine-for-opencode.wp`), `ui.col` popover kartı, `awe_vp_size` / `awe_iso_transform` / `u_rune.pixel_size` / `u_rune.scale` WGSL kontrolleri dahil.
   - `npm pack --dry-run`: çıkış `0` (33 dosya, 68.1 kB sıkıştırılmış / 272.5 kB açık).
   - `opencode api GET /api/plugin`: `wallpaper-engine-for-opencode` → `active` (`server: true, tui: true, rpc: true, gui: true`).
   - Statik marka taraması (`\b(Aegis|AEGIS)\b`): 0 kullanıcı yüzeyi eşleşmesi (yalnızca test assertion'ları ve doküman notu).

## Beşinci Tur: 250ms Watchdog Donması & Küçük Önizleme (Thumbnail) Sistemi (2026-12-29)

1. **Kök neden (`"Stopped drawing: The program ran longer than 250ms without awaiting."`):**
   - `gui/shader-bridge.js`, duvar kâğıdına tıklandığında sunucudan gelen base64 görseli `gui/constants.js` içindeki senkron `base64ToBytes()` döngüsüyle (`charCodeAt`) byte dizisine çeviriyordu; büyük resimlerde JS iş parçacığı >250ms bloke olup Desktop watchdog'unu tetikliyordu.
   - Ayrıca `src/core/service.ts` `MAX_ASSET_BYTES = 16 MiB` ham sınırını kullanıyordu (base64 ile ~21.3 MiB'a çıkıp Desktop'ın `Source::Data` `16 MiB` `data:` URL sınırını aşıyordu).
2. **Düzeltmeler:**
   - **Sıfır-döngü yerel decode (`gui/shader-bridge.js`, `gui/compat.js`):** Tüm statik görseller, Steam WE önizlemeleri ve video ilk önizlemeleri artık doğrudan `Images.Load("data:<mime>;base64,...", { maxSize })` ile Rust arka plan iş parçacığına devredilir (0 ms JS döngüsü, SHA-256 önbellek, otomatik `texAspect`, `loadGen` + `videoReadyGen` yarış koruması).
   - **Kooperatif video decode (`gui/constants.js`):** `base64ToBytesAsync()` (lookup tablosu + `yieldToHost()` / `task.delay(0)` ile parçalı decode) eklendi; `gui/shader-bridge.js` içinde doğrudan senkron `base64ToBytes(` çağrısı bırakılmadı. `video-bridge.ts` `-q:v 7` ile kompakt kare üretir.
   - **Sunucu disk önbellekli thumbnail & akıllı küçültme (`src/core/service.ts`, `src/rpc.ts`, `src/index.ts`):** `readAssetBase64` opsiyonel `thumb` ve `maxWidth` parametreleri eklendi. `MAX_ASSET_BYTES` `11 MiB` (~14.7 MiB base64 < 16 MiB sınır) yapıldı; >2.5 MiB yüksek çözünürlüklü resimler (`.gif`/`.apng`/`.svg` hariç) `ffmpeg` ile `maxWidth` düzeyine indirgenir.
   - **Tembel (lazy) kütüphane önizlemeleri (`gui/thumb-cache.js`, `gui/settings-ui.js`, `gui/init.js`):** Sayfa başına `12` kart, 56×34 px (`radius: 6`, `fit: "cover"`) önizleme: shader'lar için anlık renk kartı, URL öğeleri için `ui.image({ src })`, Steam WE / yerel öğeler için en fazla `2` eşzamanlı RPC + `48` öğelik LRU `Images.Load` önbelleği ve otomatik `Images.Release` temizliği. `filteredItems()` önbelleklendi.
3. **Beşinci tur doğrulama kanıtları:**
   - `bunx tsc --noEmit`: çıkış `0`.
   - `bun test`: **35/35 geçti** (568 `expect()`, 8 dosya, 515 ms) — `base64ToBytesAsync` pure-JS yielding testi, `thumb-cache` concurrency/LRU/release testi ve `readAssetBase64(thumb: true)` testi dahil.
   - `npm pack --dry-run`: çıkış `0` (34 dosya, 73.6 kB sıkıştırılmış / 294.3 kB açık).
   - Canlı RPC duman testi (`readAssetBase64` `we-ws:1081733658`, `thumb: true`, `maxWidth: 160`): `ok: true`, `mime: "image/jpeg"`, **`sizeBytes: 2206`** (önceden `25914` B — **11.7× daha küçük**).
   - `opencode api GET /api/plugin`: `wallpaper-engine-for-opencode` → `active` (`server`, `tui`, `rpc`, `gui`: `true`).
   - Statik marka taraması (`\b(Aegis|AEGIS)\b`): 0 kullanıcı yüzeyi eşleşmesi.

## Altıncı Tur: Gerçek 4K `scene.pkg` Çıkarıcı & Kare/Bulanık Görünüm Kök Neden Düzeltmesi (2026-12-29)

1. **Kök neden ("sadece kare uygulanıyor ve çözünürlük çok kötü"):**
   - Steam Wallpaper Engine `431960` atölye klasörlerindeki `preview.jpg` dosyaları gerçekte **`916x916` (1:1 kare)** düşük çözünürlüklü atölye ikonlarıdır; gerçek 1080p/1440p/4K widescreen arka plan dokuları `scene.pkg` arşivinin içinde yer alır.
   - Kullanıcının `config.json` dosyasında **`zoom: 0.4`** ve **`blur: 8`** kayıtlıydı (`zoom: 0.4` görüntüyü ekran ortasında küçük bir kareye küçültüp kenarlara siyah boşluk bırakıyor, `blur: 8` ise resmi aşırı bulanıklaştırıyordu).
   - Kullanıcının 150 `scene.pkg` dosyasının taranması: **118 (%79)** gömülü JPEG/PNG/WebP (`FreeImage`), **31 (%20)** LZ4 sıkıştırmalı ham RGBA8888 (`format = 0`).
2. **Düzeltmeler:**
   - **Yeni sıfır-bağımlılıklı [scene-pkg.ts](../src/core/scene-pkg.ts):** `PKGV0001..PKGV0024+` ve `TEXV0005` / `TEXI0001` / `TEXB0001..0004` ayrıştırıcı; `scene.json` arka plan katman puanlaması (`masks`/`effects`/`_normal`/`_depth` dışlanır, `background`/`bg`/`wallpaper` önceliklendirilir); gömülü JPEG/PNG/WebP kayıpsız çıkarma; saf TypeScript LZ4 blok açıcı (64 MiB sınır) + `imgWidth x imgHeight` kırpma + `ffmpeg -q:v 2` dönüştürme; `thumbsDir` altında kalıcı disk önbelleği.
   - **[service.ts](../src/core/service.ts):** `we-scene-preview` tam yüklemelerinde önce `scene.pkg` içinden gerçek yüksek çözünürlüklü arka plan çıkarılır (hata/yoklukta `previewPath` geri dönüşü). `AUTO_DOWNSCALE_THRESHOLD_BYTES` `4.5 MiB`, kalite `-q:v 2` yükseltildi.
   - **Keskin varsayılanlar & tek-tık düzeltme ([schema.ts](../src/core/schema.ts), [constants.js](../gui/constants.js), [settings-ui.js](../gui/settings-ui.js), [init.js](../gui/init.js)):** `blur: 0`, `opacity: 0.48`, `textProtection: 0.78`, `scrimOpacity: 0.16`, `settingsYieldFactor: 0.55`, `maxImageDimension: 2560`. Üst aksiyon çubuğuna tek-tık **"Tam Ekran Net"** (`actions.fitSharp`) butonu eklendi (`fit: fill`, `zoom: 1`, `blur: 0`, `maskShape: none`, `maxImageDimension: 2560`). Kart satırlarına `wrap: true` eklendi (dikey `1080x1920` pencerede kırpılmayı önler).
3. **Altıncı tur doğrulama kanıtları:**
   - Gerçek Steam WE `scene.pkg` testleri:
     - `2981249186` (**4K SCI-FI Black Hole**): `3840x2160` JPEG (`2,826,721` B, `materials/Blackholemain2.tex`, **13 ms**).
     - `3775394622` (**Agamemnon**): `3840x2160` JPEG (`919,161` B, `materials/Agamemnon Background.tex`, **6 ms**).
     - `2848922933` (**2fast2furious**): `1360x570` JPEG (LZ4 RGBA8888, `140,629` B, **121 ms**).
     - `1111119823` (**KOI**): `2560x1440` JPEG (LZ4 RGBA8888, `262,146` B, **114 ms**).
   - `bunx tsc --noEmit`: çıkış `0`.
   - `bun test`: **37/37 geçti** (580 `expect()`, 9 dosya, 424 ms).
   - `npm pack --dry-run`: çıkış `0` (35 dosya, 78.5 kB sıkıştırılmış / 311.0 kB açık).

## Yedinci Tur: Silky 2-Halkalı Gaussian Blur, Çerçeve/Zoom Uyarı Şeridi & Canlı Config Temizliği (2026-12-29)

1. **Kök neden doğrulaması (3 kullanıcı ekran görüntüsü):**
   - Canlı `config.json` içinde hâlâ `zoom: 0.4`, `blur: 8` (`1.5x` DPR'da `12px`), `maskInset: 0.03`, `settingsYieldFactor: 0.35`, `maxImageDimension: 1920` kayıtlıydı — bu yüzden `3840x2160` (`4K SCI-FI Black Hole`, `Agamemnon`) ve `3440x1440` (`Anime Girl on Nissan GTR R35`) dâhil her duvar kâğıdı ekranın ortasında küçük bir kareye küçülüp aşırı bulanık/soluk görünüyordu.
   - `838618963` (`1041uuu_pixel_arts_16`) gerçekte `500x288` DXT5 pixel-art `gifscene.pkg` (sabit piksel boyutu; `zoom: 0.4` ve `blur: 8` altında çamurlu kare gibi görünüyordu).
   - `gui/shaders/wallpaper.wgsl` içindeki 1 halkalı 9-tap yıldız blur büyük yarıçaplarda (`blur: 8 * 1.5`) bloklu hayaletleşme üretiyordu.
2. **Düzeltmeler:**
   - **[wallpaper.wgsl](../gui/shaders/wallpaper.wgsl):** `awe_sample_tex0_blurred`, toplam ağırlığı `1.0` olan **2 halkalı 13-tap Gaussian** kernel'e yükseltildi (`blur_px <= 0.05` iken tek keskin örnekleme).
   - **[settings-ui.js](../gui/settings-ui.js) & [init.js](../gui/init.js):** Kütüphane sekmesinin üstüne `zoom`, `blur`, `fit`, `maskShape`, `maskInset`, `maxImageDimension < 2560` aktifse otomatik uyarı şeridi + tek-tık **`Tam Ekran Net`** butonu eklendi. `maxImageDimension` değiştiğinde aktif duvar kâğıdı artık otomatik yeniden yükleniyor.
   - **[schema.ts](../src/core/schema.ts) & [constants.js](../gui/constants.js):** `settingsYieldFactor` varsayılanı `0.65` olarak güncellendi.
   - Canlı `config.json` yedeklenip (`config.json.bak-sharp-*`) BOM'suz UTF-8 olarak temizlendi (`zoom: 1`, `blur: 0`, `maskInset: 0`, `maxImageDimension: 2560`, `opacity: 0.52`, `settingsYieldFactor: 0.65`).
3. **Doğrulama kanıtları:**
   - `bunx tsc --noEmit`: çıkış `0`.
   - `bun test`: **37/37 geçti** (580 `expect()`, 9 dosya, 498 ms).
   - `npm pack --dry-run`: çıkış `0` (35 dosya, 79.1 kB sıkıştırılmış / 313.4 kB açık).
   - `opencode api GET /api/plugin`: `wallpaper-engine-for-opencode` → `active` (`server`, `tui`, `rpc`, `gui`: `true`).
   - `opencode api POST /api/rpc/wallpaper-engine-for-opencode/getState`: canlı yanıt `ok`.

## Sekizinci Tur: Sonraki Sayfa Hatası, Canlı Video Oynatma & Görsel Konumlandırma Kontrolleri (2026-12-29)

1. **`Sonraki` (Next Page) hatası (`"Wallpaper Engine For OpenCode arayüzü geçici olarak çizilemedi (studio)"`):**
   - `thumb-cache.js` içinde `setVisibleItems()`, `renderLibraryTab()` sırasında senkron olarak `pump()` → `Server.RpcAsync(...)` başlatıyordu (Sayfa 1 zaten önbellekte olduğu için tetiklenmiyor, Sayfa 2'de önbelleksiz öğelerde render-purity hatasına düşebiliyordu). Ayrıca `CARD_IDLE`/`CARD_ACTIVE` üzerinde `ui.frame` `wrap: true` bulunuyordu.
   - **Düzeltme:** `pump()` ve `bump()` tamamen `scheduleDelay(0, ...)` ile render döngüsü dışına taşındı; `CARD_IDLE`/`CARD_ACTIVE` `wrap: true` kaldırıldı; `renderThumbnail()` yerel `try/catch` ile korundu; `safeRender()` hata oluşursa kısa hata mesajını gösterir.
2. **Hareketli (`we-video` / `video`) duvar kâğıtları oynatılmıyordu:**
   - **Kök neden:** `idleStaticClock: true` varsayılanı yüzünden `shouldAnimateClock(cfg)` video duvar kâğıtlarında **`clock: false`** döndürüyordu; Rune GPU yeni video karelerini tekrar çizmiyordu. Ayrıca `base64ToBytesAsync` `chunkGroups: 1024` (~3 KB/parça) çok fazla yield yaparak kare hızını düşürüyordu.
   - **Düzeltme:** `shouldAnimateClock()` artık `video`, `we-video` ve aktif `videoItemId` için her zaman `clock: true` döndürür; `chunkGroups: 4096` (~12 KB/parça) ile akıcı FPS korunurken 250ms watchdog'un çok altında kalınır. Canlı `we-ws:1106929017` (`Computer Pixel Art`) testi `seq=20` JPEG kare üretimini doğruladı.
3. **Kapsamlı konumlandırma, kaydırma ve boyutlandırma kontrolleri:**
   - **[wallpaper.wgsl](../gui/shaders/wallpaper.wgsl):** Doğal WYSIWYG `pan` yönü (`- pan`: +X sağa, +Y aşağı kaydırır).
   - **[quick-popover.js](../gui/quick-popover.js):** Sağ üst `wp` paneline `Zoom`, `Pan X`, `Pan Y`, hızlı `fill/fit/center` ve **`Ortala`** butonu eklendi.
   - **[settings-ui.js](../gui/settings-ui.js):** Kütüphane sekmesine kompakt **Hızlı Çerçeveleme** şeridi (`fit`, `Zoom`, `X`, `Y`, `Ortala`); **Konum, Şekil & Efekt** sekmesine etkileşimli **3x3 Odak Izgarası**, **X/Y ince kaydırma butonları** (`-10%`, `-2%`, `0%`, `+2%`, `+10%`) ve **Hızlı Yakınlaştırma** (`0.75x..3x`) eklendi.
4. **Doğrulama kanıtları:**
   - `bunx tsc --noEmit`: çıkış `0`.
   - `bun test`: **37/37 geçti** (593 `expect()`, 9 dosya, 490 ms) — `thumb-cache` deferred-pump render-purity kontrolü dahil.
   - `npm pack --dry-run`: çıkış `0` (35 dosya, 80.5 kB sıkıştırılmış / 321.0 kB açık).
   - `opencode api GET /api/plugin`: `wallpaper-engine-for-opencode` → `active` (`server`, `tui`, `rpc`, `gui`: `true`).
   - Gerçek 236 öğelik kütüphanenin 20 sayfasının tamamı (`0..19`) tek tek simüle edildi: 0 hata.

## Dokuzuncu Tur: `shrink must be a boolean` Düzeltmesi & Video Geri Dönüş Yolu (2026-12-30)

1. **`shrink must be a boolean, got number` hatası:**
   - [settings-ui.js](../gui/settings-ui.js) `THUMB_BOX_BASE` içinde **`shrink: 0`** yazılmıştı; her fallback/shader/önbelleksiz thumbnail kartında Rune bunu reddediyordu. **`shrink: false`** olarak düzeltildi.
   - [gui-sanity.test.ts](../test/gui-sanity.test.ts) içine katı boolean prop doğrulaması eklendi (`shrink`, `wrap`, `truncate`, `mono`, `tabular`, `disabled`, `checked`, `pressed`, `showLabels`, `clearable`, `menuTrigger`).
2. **Hareketli video (`we-video` / `video`) dayanıklılığı:**
   - [compat.js](../gui/compat.js): `yieldToHost()` artık Rune'un sıfır-maliyetli `task.wait()` çağrısını kullanır.
   - [constants.js](../gui/constants.js): `B64_TABLE` `Int16Array.prototype.fill` yerine düz döngüyle doldurulur (Psychoscript uyumu).
   - [shader-bridge.js](../gui/shader-bridge.js): `runtime.videoFrames` sayacı ve hata görünürlüğü eklendi; `Images.UpdateEncodedAsync` herhangi bir nedenle başarısız olursa otomatik olarak `Images.Load("data:image/jpeg;base64,...")` canlı kare geri dönüşüne geçer (`isLiveVideoFrame` bayrağıyla video döngüsü korunur).
   - **Not:** Steam WE `we-scene-preview` öğeleri (`4K SCI-FI Black Hole` vb.) tescilli C++/GLSL partikül motoru kullanan `scene.pkg` sahneleridir; tam çözünürlüklü statik arka plan çıkarılır. Gerçek hareketli videolar için Kütüphane'de **`Video`** filtresindeki (`WE-VIDEO`) öğeler veya **7 canlı WGSL GPU shader** seçilmelidir.
3. **Doğrulama kanıtları:**
   - `bunx tsc --noEmit`: çıkış `0`.
   - `bun test`: **37/37 geçti** (593 `expect()`, 9 dosya, 457 ms).
   - `npm pack --dry-run`: çıkış `0` (35 dosya, 80.7 kB sıkıştırılmış / 322.5 kB açık).
   - `rg "\bshrink\s*:\s*[0-9]" gui`: 0 eşleşme.

## Onuncu Tur: Tüm Kütüphane Denetimi — DXT1/3/5 Kod Çözücü, Çözünürlük Koruması & Video Düzeltmeleri (2026-12-30)

1. **Tam kütüphane taraması (167 `scene` + 30 `video`):**
   - `120` gömülü JPEG/PNG/WebP, `24` LZ4 RGBA8888, **`5` yalnızca DXT (`fmt=4/6/7`)** (`BMW M3 E30 4K`, `Chainsaw Man-Reze 4K`, `Adventure Time Tree House 4K`, `cybersigilism girl`, `VanGogh`).
   - `8` video öğesi: dikey (`720x1280`), kare/4:3 ve yüksek boyutlu 4K (`4534x2550` 302 MB, `2560x1440 @ 50fps` 151–448 MB).
2. **Düzeltmeler:**
   - **[scene-pkg.ts](../src/core/scene-pkg.ts):** Saf TypeScript **BC1 (DXT1, `fmt=7`) + BC2 (DXT3, `fmt=6`) + BC3 (DXT5, `fmt=4`)** blok kod çözücü ve sıfır-bağımlılıklı `readImageDimensions()` (JPEG/PNG/GIF/WebP başlık okuyucu) eklendi. Uzun kenar bazlı ölçekleme (`if(gte(iw,ih),...)`) ile dikey ve yatay tüm görseller dengeli boyutlandırılır.
   - **[service.ts](../src/core/service.ts):** `scene-v2-` önbellek anahtarı; çıkarılan `scene.pkg` görselinin piksel alanı `preview.jpg`'den küçükse daha yüksek çözünürlüklü `preview.jpg` korunur. `readAssetBase64` ve `readVideoFrame` kesin `width`/`height` döndürür.
   - **[video-bridge.ts](../src/core/video-bridge.ts):** `stop()` artık eski `latestFrame`'i sıfırlar (video geçişinde eski kare sızıntısı bitti); `-threads 4`, `-pix_fmt yuvj420p`, çift-sayı yuvarlamalı uzun kenar ölçekleyici (dikey/yatay/kare), `STALL_TIMEOUT_MS = 20s` ve JPEG `SOF` `width`/`height` okuyucu eklendi.
   - **[shader-bridge.js](../gui/shader-bridge.js):** Sunucunun döndürdüğü `width`/`height` değerlerini anında `runtime.texAspect`'e uygular.
3. **Doğrulama kanıtları:**
   - 5/5 önceden `DXT_ONLY` sahne tam çözünürlükle çıkarıldı (`2560x1440` BMW M3 E30 4K / Chainsaw Man-Reze 4K / Adventure Time Tree House 4K, `2410x2974` cybersigilism girl, `2560x2560` VanGogh; 133–295 ms).
   - `bunx tsc --noEmit`: çıkış `0`.
   - `bun test`: **39/39 geçti** (603 `expect()`, 9 dosya).
   - `npm pack --dry-run`: çıkış `0` (35 dosya).

## On Birinci Tur: RAM, Disk, Ölü Kod & Sıcak Yol Optimizasyonu (2026-12-30)

1. **Disk önbelleği sınırı ([config-store.ts](../src/core/config-store.ts), [service.ts](../src/core/service.ts)):**
   - `pruneDiskCache(thumbsDir, { maxBytes: 48 MiB, maxFiles: 300 })` eklendi; eski v1 `scene-<8hex>.*` kalıntılarını ve en eski LRU dosyaları otomatik temizler (başlangıçta, taramada ve en fazla 30 sn'de bir önbellek erişiminde).
   - Gerçek sonuç: `<data>\thumbs` **21.29 MB (41 dosya) → 0.74 MB (25 dosya)** düştü (**20.55 MB / %96.5 alan kazanımı**).
2. **Düşük tepe RAM kullanımı ([scene-pkg.ts](../src/core/scene-pkg.ts), [video-bridge.ts](../src/core/video-bridge.ts)):**
   - `extractSceneBackground()` artık tüm `scene.pkg` (100–256 MB) dosyasını RAM'e okumak yerine `fs.openSync` / `fs.readSync` ile yalnızca başlık (`<= 1 MiB`), `scene.json`, 256 B aday `.tex` başlıkları ve kazanan tek mip-0 yükünü (`~1–4 MB`) okur.
   - `VideoBridge`: `MAX_BUFFER_BYTES` `8 MiB → 4 MiB`; boş tamponda gereksiz `Buffer.concat` atlanır.
3. **Sıfır-ayırma (zero-allocation) sıcak yollar ([constants.js](../gui/constants.js), [shader-bridge.js](../gui/shader-bridge.js), [thumb-cache.js](../gui/thumb-cache.js)):**
   - `packUniforms(config, rt, targetArr)` önceden ayrılmış `uniformBufMain` / `uniformBufSidebar` dizilerini yeniden kullanır (canlı slider sürüklemesinde 0 GC dizi ayırması).
   - `updateUniformsOnly()` gereksiz `Theme.Resolve` / `App.Route()` çağrılarını atlar.
   - `thumb-cache.js` `pendingQueue` en fazla `60` öğeyle sınırlandı.
4. **Doğrulama kanıtları:**
   - `bunx tsc --noEmit`: çıkış `0`.
   - `bun test`: **40/40 geçti** (608 `expect()`, 9 dosya, 477 ms).
   - `npm pack --dry-run`: çıkış `0` (35 dosya, 84.6 kB sıkıştırılmış / 337.0 kB açık).
   - `opencode api GET /api/plugin`: `wallpaper-engine-for-opencode` → `active` (`server`, `tui`, `rpc`, `gui`: `true`).

## Headless / Manuel Kontrol Gerektiren Noktalar

- Desktop'ın normal (bayraksız) açılışında ilk kez `shaders` ve `server-rpc` yetki onayı sorarsa kullanıcı tarafından **Settings > Extensions > Plugins** üzerinden onaylanmalıdır.
- Canlı TUI arayüzünde `/wallpaper-studio` görsel hizalaması ve Desktop'ta 7 shader + slider/popover görsel akıcılığı manuel gözle kontrol edilmelidir.
