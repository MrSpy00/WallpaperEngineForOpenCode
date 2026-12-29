# Tasarım Dokümanı — `WallpaperEngineForOpenCode`

## 1. Problem ve Amaç

OpenCode V2 Desktop, Electron/DOM yerine yerel **Rune GPU** motoru kullanır. Bu yüzden web/CSS tabanlı duvar kâğıdı eklentileri (ör. `dsh-wallpaper-engine`'in DOM/WebWallGL katmanı) doğrudan taşınamaz. Amaç, `dsh-wallpaper-engine`'in sunduğu görsel zenginlik, sıvı cam (liquid glass), Steam Wallpaper Engine kütüphanesi, preset ekosistemi ve performans disiplinini **OpenCode V2'nin yerel WGSL shader, RPC ve TUI API'leriyle** sıfır model token maliyetiyle yeniden inşa etmektir.

## 2. Neden Plugin?

Statik skill, betik veya config dosyası:
- Desktop GPU shader pipeline'ına (`Shaders.SetWindowShader`) erişemez,
- Canlı uniform güncellemesi ve çift doku crossfade yapamaz,
- Steam Wallpaper Engine `431960` kütüphanesini arka planda tarayıp GUI/TUI arasında RPC ile eşitleyemez,
- TUI rotası/keymap/footer slotu ekleyemez.

Bu nedenle çok parçalı tek bir OpenCode V2 paketi (`server` + `rpc` + `tui` + `gui-experimental`) gereklidir.

## 3. Değerlendirilen Yaklaşımlar

| Yaklaşım | Avantaj | Dezavantaj | Karar |
| :--- | :--- | :--- | :--- |
| **A. Sadece `ThemeSpec` / `ColorFilterSpec`** | Yetki gerektirmez | Duvar kâğıdı, blur, WGSL, Steam kütüphanesi yok | Reddedildi |
| **B. `ui.embed` / Chromium WebView katmanı** | Web/Scene doğrudan oynatılabilir | Tüm pencere arkasına yerleşemez, ağır RAM/GPU, yüksek risk | Reddedildi |
| **C. Yerel Rune WGSL (`SetWindowShader`) + Server RPC Video Bridge + TUI** | Gerçek tam pencere GPU kompozitleme, 0 idle CPU, 0 token, güncelleme dayanıklı | `scene`/`web` projeleri önizleme görseliyle gösterilir | **Seçildi** |

## 4. Mimari

```text
[Server: src/index.ts + src/rpc.ts]  <── JSON Schema RPC (wallpaper-engine-for-opencode) ──>  [Desktop GUI: gui/*]
  ├─ config-store.ts (atomik JSON + LRU disk prune)                                     ├─ init.js (Store + RPC sync + AddTitlebarItem)
  ├─ wallpaper-scanner.ts (Steam VDF + 431960 + custom)                                 ├─ compat.js (feature detection + task timers)
  ├─ scene-pkg.ts (range-read PKGV/TEX + LZ4 + DXT1/3/5)                                ├─ shader-bridge.js (WGSL + Images.Load + video)
  ├─ video-bridge.ts (ffmpeg tek-slot JPEG + SOF boyut)                                 ├─ thumb-cache.js (deferred LRU thumbnails)
  └─ rotation.ts / schema.ts                                                            ├─ shaders/wallpaper.wgsl (7 shader + 13-tap Gaussian)
                                                                                        ├─ settings-ui.js (5 sekmeli stüdyo + 3x3 odak)
[TUI: src/tui.tsx]  <── RPC / yerel fallback ──>                                        └─ quick-popover.js (Titlebar hızlı kontrol paneli)
  ├─ /wallpaper-studio (ASCII/Unicode önizleme)
  └─ home.footer.status + opsiyonel home.footer banner
```

## 5. Güvenlik, Gizlilik ve Güncelleme Dayanıklılığı

- **Yetkiler:** `plugin.toml` yalnızca `["shaders", "server-rpc"]` bildirir.
- **Yol güvenliği:** `readAssetBase64` / `readVideoFrame` yalnızca taranmış `WallpaperItem.id` değerlerini kabul eder; `isPathWithinAllowedRoots` (`realpathSync` + `path.resolve`) ile traversal ve symlink kaçışı önlenir.
- **Süreç güvenliği:** `ffmpeg` doğrudan argüman dizisiyle başlatılır; shell interpolasyonu yoktur.
- **Güncelleme dayanıklılığı:** `contract = "1.22"` sabit tabanı, `compat.js` ile servis/metot varlık kontrolü, `schemaVersion` migrasyonu ve RPC kapalıyken bağımsız çalışma modu (fallback).
- **Performans:** Statik görsellerde `clock: false`, blur `<= 0.05` olduğunda erken çıkış, video için tek-slot ring buffer, odak/gizleme/reduced-motion otomatik duraklatma ve `view.Memo` ile değişmeyen karelerde 0 JS çalışması.
- **Geri alma:** Yalnızca junction bağlantısını kaldırmak yeterlidir; proje kaynak dosyaları korunur:
  ```powershell
  Remove-Item "$env:USERPROFILE\.config\opencode\plugins\WallpaperEngineForOpenCode"
  ```
  (`opencode.json` girdisi kullanıldıysa o girdi kaldırılır; tüm shader ve kaynaklar `ctx.Disposing` ile otomatik serbest bırakılır.)
