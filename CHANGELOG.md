# Changelog

All notable changes to **WallpaperEngineForOpenCode** are documented in this file.

## [0.0.1] — 2026-12-30

### Added
- Multi-part OpenCode V2 plugin (`server`, `rpc`, `tui`, `gui-experimental` Contract `1.22+`) with **0 LLM token overhead**.
- **7 live WGSL GPU shaders** (`Aurora`, `Nebula`, `Matrix`, `Silk`, `Synthwave`, `Bokeh`, `Breathing Mesh`) rendered in isotropic square-pixel coordinates across landscape, portrait, ultrawide, and HiDPI displays.
- **Steam Wallpaper Engine (`431960`) `scene.pkg` extractor** (`src/core/scene-pkg.ts`) using range-read file descriptors (`fs.openSync`/`fs.readSync`) with embedded JPEG/PNG/WebP extraction, pure-TypeScript LZ4 block decompression, and pure-TypeScript **BC1 (DXT1) / BC2 (DXT3) / BC3 (DXT5)** decoders.
- **Resolution guard** (`readImageDimensions`) ensuring extracted scene layers never downgrade below `preview.jpg`.
- **Live video bridge** (`src/core/video-bridge.ts`) with bounded MJPEG streaming, longest-side even scaling for landscape/portrait/4K videos, `-threads 4`, `-pix_fmt yuvj420p`, JPEG `SOF` dimension parsing, and automatic preview fallback when `ffmpeg` is unavailable.
- **5-tab Settings Studio** (`Library`, `Appearance & Glass`, `Position, Shape & FX`, `Performance`, `Presets & Backup`), 8 built-in presets, interactive **3x3 Focus Grid**, fine X/Y nudge buttons, quick zoom chips, compact Library Quick Framing bar, active framing/blur warning banner with 1-click **Full Sharp**, and native **localized titlebar popover** (`ctx.AddTitlebarItem`, `id: "wallpaper"`).
- **Lazy LRU thumbnail cache** (`gui/thumb-cache.js`) with deferred pump (render-pure), max 2 concurrent RPCs, 60-item queue cap, and 48-entry `Images.Release` LRU eviction.
- **Silky 2-ring 13-tap Gaussian blur** in `gui/shaders/wallpaper.wgsl` (single sharp tap when `blur: 0`).
- **Bounded LRU disk cache** (`pruneDiskCache`: 48 MiB / 300 files, auto-removes stale v1 `scene-*` extracts).
- **Zero-allocation uniform packing** (`uniformBufMain` / `uniformBufSidebar`) for lag-free slider drags.
- **Off-thread `Images.Load("data:...", { maxSize })`** static decode + cooperative `task.wait()` chunked `base64ToBytesAsync()` preventing Desktop's 250 ms watchdog fault.
- **TUI companion** (`src/tui.tsx`) with `/wallpaper-studio`, `/wallpaper-next`, `/wallpaper-toggle`, `/wallpaper-preset`, and home footer slot.
- **Single-source-of-truth constants** (`src/core/meta.ts` and `gui/constants.js`) with dynamic `package.json` version lookup and zero hardcoded plugin IDs/titles.
- **Expanded `.gitignore`** covering Bun/Node/TS outputs, packages, local secrets, runtime caches, backups, logs, and OS/editor files.
- **Localized titlebar button (`id: "wallpaper"`)** showing `Wallpaper` (EN) / `Duvar Kâğıdı` (TR) with localized paused/off status variants instead of `wp`.
- Bilingual **Türkçe / English** UI (`en.json`, `tr.json` at 100% key parity), README with SVG flags, and copy-paste agent setup prompt.
