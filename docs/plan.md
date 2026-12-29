# Uygulama Planı — `WallpaperEngineForOpenCode`

- [x] `OPENCODE_V2_INTERNALS.md` oluştur ve kök `AGENTS.md` referanslarına bağla
- [x] Proje iskeleti ve temel dokümanlar (`package.json`, `tsconfig.json`, `AGENTS.md`, `README.md`, `docs/*`)
- [x] Çekirdek modüller (`src/core/*`) ve birim testleri (`test/*.test.ts`)
- [x] RPC sözleşmesi (`src/rpc.ts`), Server parçası (`src/index.ts`) ve adaptör testleri
- [x] Native Desktop GUI (`gui/*`): manifest, `wallpaper.wgsl`, `compat.js`, `shader-bridge.js`, `settings-ui.js`, `quick-popover.js`, `init.js`, ikonlar, `en/tr` çevirileri
- [x] Native TUI eşlikçisi (`src/tui.tsx`)
- [x] `bun install`, `bunx tsc --noEmit`, `bun test`, `npm pack --dry-run`
- [x] `aegis-installer` protokolüyle güvenli yerel kurulum, canlı host/RPC/ffmpeg/Steam/Desktop doğrulaması ve temizlik
