import { spawnSync } from "node:child_process"
import fs from "node:fs"
import path from "node:path"
import {
  buildStorePaths,
  loadConfig,
  loadCustomPresets,
  loadLibraryCache,
  pruneDiskCache,
  saveConfig,
  saveCustomPresets,
  saveLibraryCache,
  type ConfigStorePaths,
} from "./config-store.js"
import { DEFAULT_EXPORT_PRESET_NAME, DISPLAY_NAME } from "./meta.js"
import { pickNextWallpaper } from "./rotation.js"
import {
  BUILT_IN_PRESETS,
  BUILT_IN_SHADERS,
  createDefaultConfig,
  mergeConfigPatch,
  parseImportedPreset,
  sanitizePresetForExport,
  type PresetRecord,
  type RotationOrder,
  type ShaderPresetId,
  type WallpaperConfig,
  type WallpaperItem,
} from "./schema.js"
import { VideoBridge, detectFfmpegPath } from "./video-bridge.js"
import { extractSceneBackground, readImageDimensions } from "./scene-pkg.js"
import {
  IMAGE_EXTENSIONS,
  VIDEO_EXTENSIONS,
  computeCounts,
  isPathWithinAllowedRoots,
  scanAllWallpapers,
  stableShortHash,
} from "./wallpaper-scanner.js"

// Desktop `Source::Data` caps `data:` URLs at 16 MiB (base64 expands raw bytes by ~4/3).
const APP_VERSION: string = (() => {
  try {
    const raw = fs.readFileSync(new URL("../../package.json", import.meta.url), "utf8")
    const parsed = JSON.parse(raw) as { version?: unknown }
    return typeof parsed.version === "string" && parsed.version.trim().length > 0 ? parsed.version.trim() : "0.0.0"
  } catch {
    return "0.0.0"
  }
})()
// Keeping raw transfers <= 11 MiB ensures the data URL always stays under 16 MiB.
const MAX_ASSET_BYTES = 11 * 1024 * 1024
const AUTO_DOWNSCALE_THRESHOLD_BYTES = 4.5 * 1024 * 1024
const MAX_THUMB_FALLBACK_BYTES = 384 * 1024
const MAX_IMPORT_BYTES = 250 * 1024 * 1024 // 250 MiB cap for local import copy
const ANIMATED_OR_VECTOR_EXTS = new Set([".gif", ".apng", ".svg"])

const MIME_MAP: Record<string, string> = {
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".gif": "image/gif",
  ".apng": "image/apng",
  ".avif": "image/avif",
  ".bmp": "image/bmp",
  ".svg": "image/svg+xml",
}

export interface WallpaperServiceEvents {
  onStateChanged?: (payload: Record<string, unknown>) => void
  onLibraryChanged?: (payload: Record<string, unknown>) => void
}

export interface WallpaperServiceOptions {
  paths?: ConfigStorePaths
  steamRootsOverride?: string[]
  events?: WallpaperServiceEvents
}

export class WallpaperEngineService {
  private readonly paths: ConfigStorePaths
  private readonly steamRootsOverride?: string[]
  private readonly events: WallpaperServiceEvents
  private readonly videoBridge = new VideoBridge()
  private config: WallpaperConfig
  private customPresets: PresetRecord[]
  private items: WallpaperItem[] = []
  private steamRoots: string[] = []
  private scannedAt = 0
  private lastPruneAt = 0

  constructor(options: WallpaperServiceOptions = {}) {
    this.paths = options.paths ?? buildStorePaths()
    this.steamRootsOverride = options.steamRootsOverride
    this.events = options.events ?? {}

    const loaded = loadConfig(this.paths)
    this.config = loaded.config
    this.customPresets = loadCustomPresets(this.paths)

    const cached = loadLibraryCache(this.paths)
    if (cached) {
      this.items = cached.items
      this.steamRoots = cached.steamRoots
      this.scannedAt = cached.scannedAt
    } else {
      this.scanLibrary()
    }
    this.maybePruneCache(true)
  }

  private maybePruneCache(force = false): void {
    const now = Date.now()
    if (!force && now - this.lastPruneAt < 30_000) return
    this.lastPruneAt = now
    pruneDiskCache(this.paths.thumbsDir)
  }

  private allPresets(): PresetRecord[] {
    return [...BUILT_IN_PRESETS, ...this.customPresets]
  }

  private allowedRoots(): string[] {
    return [
      this.paths.importsDir,
      this.paths.thumbsDir,
      ...this.steamRoots,
      ...this.config.library.customFolders,
    ]
  }

  public getState() {
    return {
      config: this.config,
      presets: this.allPresets(),
      builtInShaders: [...BUILT_IN_SHADERS],
      counts: computeCounts(this.items),
      capabilities: {
        ffmpeg: this.videoBridge.isAvailable(),
        steamFound: this.steamRoots.length > 0,
        steamRootCount: this.steamRoots.length,
        version: APP_VERSION,
        videoStatus: this.videoBridge.getStatus(),
      },
    }
  }

  public updateSettings(patch: Record<string, unknown>) {
    const prev = this.config
    const prevCustomFolders = prev.library.customFolders.join("\0")
    this.config = saveConfig(mergeConfigPatch(prev, patch), this.paths)

    if (!this.config.enabled || this.config.paused || this.config.activeKind === "shader") {
      this.videoBridge.stop()
    }
    if (prevCustomFolders !== this.config.library.customFolders.join("\0")) {
      this.scanLibrary()
    }

    const payload = { config: this.config }
    this.events.onStateChanged?.(payload)
    return payload
  }

  public listWallpapers() {
    return {
      items: this.items,
      counts: computeCounts(this.items),
      steamRoots: this.steamRoots,
      scannedAt: this.scannedAt,
    }
  }

  public scanLibrary() {
    const res = scanAllWallpapers({
      steamRoots: this.steamRootsOverride,
      customFolders: this.config.library.customFolders,
      importedItems: this.config.library.importedItems,
      includeBuiltInShaders: true,
    })
    this.items = res.items
    this.steamRoots = res.steamRoots
    this.scannedAt = res.scannedAt
    saveLibraryCache(
      { scannedAt: this.scannedAt, steamRoots: this.steamRoots, items: this.items },
      this.paths,
    )
    this.maybePruneCache(true)
    const payload = {
      items: this.items,
      counts: res.counts,
      steamRoots: this.steamRoots,
      scannedAt: this.scannedAt,
    }
    this.events.onLibraryChanged?.(payload)
    return payload
  }

  public selectWallpaper(id: string) {
    const item = this.items.find((x) => x.id === id)
    if (!item) {
      return { ok: false, error: `Wallpaper not found: ${id}`, config: this.config }
    }
    const patch: Record<string, unknown> = {
      enabled: true,
      paused: false,
      activeId: item.id,
      activeKind: item.kind,
    }
    if (item.kind === "shader") {
      const shaderId = item.id.replace(/^shader:/, "") as ShaderPresetId
      patch.shaderPreset = shaderId
      this.videoBridge.stop()
    }
    this.config = saveConfig(mergeConfigPatch(this.config, patch), this.paths)
    this.events.onStateChanged?.({ config: this.config, activeItem: item })
    return { ok: true, config: this.config, activeItem: item }
  }

  public nextWallpaper(order?: RotationOrder, favoritesOnly = false) {
    const picked = pickNextWallpaper(this.items, this.config.activeId, {
      order: order ?? this.config.rotation.order,
      includeTypes: this.config.rotation.includeTypes,
      hiddenIds: this.config.library.hiddenIds,
      favoriteIds: this.config.library.favoriteIds,
      favoritesOnly,
    })
    if (!picked) {
      return { ok: false, error: "No eligible wallpaper available.", config: this.config }
    }
    return this.selectWallpaper(picked.id)
  }

  private ensureFfmpegImage(
    sourcePath: string,
    cacheKey: string,
    maxWidth: number,
    quality: number,
    seekSeconds?: number,
  ): string | null {
    const ffmpeg = detectFfmpegPath()
    if (!ffmpeg) return null
    try {
      if (!fs.existsSync(this.paths.thumbsDir)) {
        fs.mkdirSync(this.paths.thumbsDir, { recursive: true })
      }
      const outPath = path.join(this.paths.thumbsDir, `${cacheKey}.jpg`)
      if (fs.existsSync(outPath)) {
        const st = fs.statSync(outPath)
        if (st.size > 0 && st.size <= MAX_ASSET_BYTES) return outPath
      }
      const safeW = Math.max(64, Math.min(3840, Math.round(maxWidth)))
      const safeQ = Math.max(2, Math.min(18, Math.round(quality)))
      const args: string[] = ["-hide_banner", "-loglevel", "error", "-y"]
      if (typeof seekSeconds === "number" && seekSeconds > 0) {
        args.push("-ss", String(seekSeconds))
      }
      args.push(
        "-i",
        sourcePath,
        "-an",
        "-sn",
        "-dn",
        "-frames:v",
        "1",
        "-vf",
        `scale='min(${safeW},iw)':-2`,
        "-q:v",
        String(safeQ),
        outPath,
      )
      const res = spawnSync(ffmpeg, args, { timeout: 6000, windowsHide: true })
      if (res.status === 0 && fs.existsSync(outPath)) {
        const st = fs.statSync(outPath)
        if (st.size > 0 && st.size <= MAX_ASSET_BYTES) return outPath
      }
    } catch {
      // best effort
    }
    return null
  }

  public readAssetBase64(
    id: string,
    preferPreview = false,
    options?: { thumb?: boolean; maxWidth?: number },
  ): {
    ok: boolean
    id?: string
    mime?: string
    sizeBytes?: number
    base64?: string
    thumb?: boolean
    width?: number
    height?: number
    error?: string
  } {
    const item = this.items.find((x) => x.id === id)
    if (!item) return { ok: false, error: "Item not found." }
    const wantThumb = Boolean(options?.thumb)
    const isVideo = item.kind === "video" || item.kind === "we-video"
    const isScenePreview = item.kind === "we-scene-preview"
    let targetPath = (preferPreview || wantThumb || isVideo)
      ? (item.previewPath ?? item.filePath)
      : (item.filePath ?? item.previewPath)

    // For Steam Wallpaper Engine scene projects, extract the real full-resolution
    // 1080p/1440p/4K background texture from `scene.pkg` (supports JPEG/PNG/WebP, LZ4 RGBA, DXT1/3/5).
    // Only replace `previewPath` when the extracted image is strictly higher resolution.
    if (isScenePreview && !wantThumb && item.previewPath && isPathWithinAllowedRoots(item.previewPath, this.allowedRoots())) {
      const pkgPath = path.join(path.dirname(item.previewPath), "scene.pkg")
      if (fs.existsSync(pkgPath) && isPathWithinAllowedRoots(pkgPath, this.allowedRoots())) {
        try {
          const pkgStat = fs.statSync(pkgPath)
          const reqMaxW = Math.max(640, Math.min(3840, Math.round(options?.maxWidth ?? this.config.performance.maxImageDimension ?? 2560)))
          const sceneKey = `scene-v2-${stableShortHash(`${pkgPath}:${pkgStat.size}:${Math.floor(pkgStat.mtimeMs)}:${reqMaxW}`)}`
          const extracted = extractSceneBackground(pkgPath, this.paths.thumbsDir, sceneKey, reqMaxW)
          if (extracted && fs.existsSync(extracted.path)) {
            const previewDims = readImageDimensions(item.previewPath)
            const previewPixels = previewDims ? previewDims.width * previewDims.height : 0
            const extDims = extracted.width > 0 && extracted.height > 0
              ? { width: extracted.width, height: extracted.height }
              : readImageDimensions(extracted.path)
            const extPixels = extDims ? extDims.width * extDims.height : 0
            if (extPixels === 0 || extPixels >= previewPixels) {
              targetPath = extracted.path
            }
          }
        } catch {
          // graceful fallback to previewPath
        }
      }
    }

    if (!targetPath) return { ok: false, error: "Item has no local file." }

    if (!isPathWithinAllowedRoots(targetPath, this.allowedRoots())) {
      return { ok: false, error: "Access denied: path outside allowed roots." }
    }
    if (!fs.existsSync(targetPath)) {
      return { ok: false, error: "Asset file no longer exists on disk." }
    }

    const ext = path.extname(targetPath).toLowerCase()
    const isImageMime = Boolean(MIME_MAP[ext])
    const isVideoFile = VIDEO_EXTENSIONS.has(ext)
    if (!isImageMime && !(wantThumb && isVideoFile)) {
      return { ok: false, error: `Not a directly readable image format: ${ext}` }
    }

    let stat: fs.Stats
    try {
      stat = fs.statSync(targetPath)
    } catch {
      return { ok: false, error: "Failed to inspect file." }
    }

    let readPath = targetPath
    let mime = MIME_MAP[ext] ?? "image/jpeg"

    if (wantThumb) {
      const thumbW = Math.max(80, Math.min(320, Math.round(options?.maxWidth ?? 160)))
      const cacheKey = `thumb-${stableShortHash(`${targetPath}:${stat.size}:${Math.floor(stat.mtimeMs)}:${thumbW}`)}`
      const generated = this.ensureFfmpegImage(
        targetPath,
        cacheKey,
        thumbW,
        7,
        isVideoFile ? 0.5 : undefined,
      )
      if (generated) {
        readPath = generated
        mime = "image/jpeg"
      } else if (!isImageMime || stat.size > MAX_THUMB_FALLBACK_BYTES) {
        return { ok: false, error: "Thumbnail unavailable for large or video asset." }
      }
    } else if (isImageMime) {
      const maxW = Math.max(640, Math.min(3840, Math.round(options?.maxWidth ?? this.config.performance.maxImageDimension ?? 2560)))
      const shouldDownscale =
        stat.size > MAX_ASSET_BYTES ||
        (stat.size > AUTO_DOWNSCALE_THRESHOLD_BYTES && !ANIMATED_OR_VECTOR_EXTS.has(ext))
      if (shouldDownscale) {
        const cacheKey = `full-${stableShortHash(`${targetPath}:${stat.size}:${Math.floor(stat.mtimeMs)}:${maxW}`)}`
        const resized = this.ensureFfmpegImage(targetPath, cacheKey, maxW, 2)
        if (resized) {
          readPath = resized
          mime = "image/jpeg"
        } else if (stat.size > MAX_ASSET_BYTES) {
          return { ok: false, error: `Image exceeds ${MAX_ASSET_BYTES / (1024 * 1024)} MiB RPC limit.` }
        }
      }
    }

    try {
      const finalStat = fs.statSync(readPath)
      if (finalStat.size > MAX_ASSET_BYTES) {
        return { ok: false, error: `Image exceeds ${MAX_ASSET_BYTES / (1024 * 1024)} MiB RPC limit.` }
      }
      if (readPath.startsWith(this.paths.thumbsDir)) {
        try {
          const now = new Date()
          fs.utimesSync(readPath, now, now)
        } catch {
          // ignore
        }
        this.maybePruneCache(false)
      }
      const buf = fs.readFileSync(readPath)
      const dims = readImageDimensions(readPath)
      return {
        ok: true,
        id: item.id,
        mime,
        sizeBytes: buf.length,
        base64: buf.toString("base64"),
        thumb: wantThumb,
        ...(dims && dims.width > 0 && dims.height > 0 ? { width: dims.width, height: dims.height } : {}),
      }
    } catch (err) {
      return { ok: false, error: err instanceof Error ? err.message : String(err) }
    }
  }

  public readVideoFrame(id: string, lastSeq = 0) {
    const item = this.items.find((x) => x.id === id)
    if (!item) return { ok: false, error: "Item not found." }
    if (item.kind !== "video" && item.kind !== "we-video") {
      return { ok: false, error: "Item is not a video wallpaper." }
    }
    if (!item.filePath || !isPathWithinAllowedRoots(item.filePath, this.allowedRoots())) {
      return { ok: false, error: "Video path outside allowed roots." }
    }
    if (!this.videoBridge.isAvailable()) {
      // Graceful fallback to preview image when ffmpeg is missing
      const preview = item.previewPath ? this.readAssetBase64(item.id, true) : { ok: false }
      return {
        ok: false,
        ffmpegMissing: true,
        error: "ffmpeg is not installed on PATH; showing preview fallback.",
        fallbackPreview: preview.ok ? preview : null,
      }
    }

    const started = this.videoBridge.start(
      item.id,
      item.filePath,
      this.config.performance.videoFps,
      this.config.performance.videoMaxWidth,
    )
    if (!started) {
      return { ok: false, error: this.videoBridge.getStatus().error ?? "Failed to start decoder." }
    }

    const frame = this.videoBridge.getLatestFrame()
    if (!frame) {
      return { ok: true, pending: true, seq: lastSeq }
    }
    if (frame.seq <= lastSeq) {
      return { ok: true, unchanged: true, seq: frame.seq }
    }
    return {
      ok: true,
      seq: frame.seq,
      mime: "image/jpeg",
      base64: frame.base64,
      width: frame.width,
      height: frame.height,
      fps: frame.fps,
    }
  }

  public stopVideo() {
    this.videoBridge.stop()
    return { ok: true }
  }

  public importLocalFile(filePath: string, title?: string) {
    if (!filePath || typeof filePath !== "string" || filePath.includes("\0")) {
      return { ok: false, error: "Invalid file path." }
    }
    const resolved = path.resolve(filePath)
    if (!fs.existsSync(resolved)) {
      return { ok: false, error: "File does not exist." }
    }
    let stat: fs.Stats
    try {
      stat = fs.statSync(resolved)
    } catch {
      return { ok: false, error: "Cannot stat file." }
    }
    if (!stat.isFile()) return { ok: false, error: "Path is not a file." }
    if (stat.size > MAX_IMPORT_BYTES) {
      return { ok: false, error: "File exceeds 250 MiB import limit." }
    }

    const ext = path.extname(resolved).toLowerCase()
    const isImage = IMAGE_EXTENSIONS.has(ext)
    const isVideo = VIDEO_EXTENSIONS.has(ext)
    if (!isImage && !isVideo) {
      return { ok: false, error: `Unsupported file type: ${ext}` }
    }

    if (!fs.existsSync(this.paths.importsDir)) {
      fs.mkdirSync(this.paths.importsDir, { recursive: true })
    }
    const id = `local:${stableShortHash(`${resolved}:${stat.size}:${Date.now()}`)}`
    const destName = `${id.replace(":", "-")}${ext}`
    const destPath = path.join(this.paths.importsDir, destName)
    fs.copyFileSync(resolved, destPath)

    const item: WallpaperItem = {
      id,
      title: title?.trim() || path.basename(resolved, ext),
      kind: isVideo ? "video" : "image",
      source: "local",
      filePath: destPath,
      previewPath: isImage ? destPath : undefined,
      tags: ["local", isVideo ? "video" : "image"],
      sizeBytes: stat.size,
      addedAt: Date.now(),
    }

    const importedItems = [...this.config.library.importedItems, item]
    this.config = saveConfig(mergeConfigPatch(this.config, { library: { importedItems } }), this.paths)
    this.scanLibrary()
    return { ok: true, item, config: this.config }
  }

  public removeImported(id: string) {
    const existing = this.config.library.importedItems.find((i) => i.id === id)
    if (!existing) return { ok: false, error: "Imported item not found." }
    if (existing.filePath && isPathWithinAllowedRoots(existing.filePath, [this.paths.importsDir])) {
      try {
        if (fs.existsSync(existing.filePath)) fs.unlinkSync(existing.filePath)
      } catch {
        // best effort
      }
    }
    const importedItems = this.config.library.importedItems.filter((i) => i.id !== id)
    this.config = saveConfig(mergeConfigPatch(this.config, { library: { importedItems } }), this.paths)
    this.scanLibrary()
    return { ok: true, config: this.config }
  }

  public savePreset(name: string, description = "") {
    const trimmed = name.trim().slice(0, 80)
    if (!trimmed) return { ok: false, error: "Preset name is required." }
    const slug = trimmed.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "") || "preset"
    const preset: PresetRecord = {
      id: `custom:${slug}-${Date.now().toString(36)}`,
      name: trimmed,
      description: description.trim().slice(0, 240),
      builtIn: false,
      activeKind: this.config.activeKind === "shader" ? "shader" : undefined,
      shaderPreset: this.config.shaderPreset,
      appearance: { ...this.config.appearance },
      performance: { ...this.config.performance },
      createdAt: Date.now(),
    }
    this.customPresets = [...this.customPresets, preset]
    saveCustomPresets(this.customPresets, this.paths)
    this.events.onStateChanged?.({ presets: this.allPresets() })
    return { ok: true, preset, presets: this.allPresets() }
  }

  public applyPreset(id: string) {
    const preset = this.allPresets().find((p) => p.id === id)
    if (!preset) return { ok: false, error: `Preset not found: ${id}` }
    const patch: Record<string, unknown> = {
      enabled: true,
      appearance: preset.appearance,
    }
    if (preset.performance) patch.performance = preset.performance
    if (preset.shaderPreset) {
      patch.shaderPreset = preset.shaderPreset
      if (preset.activeKind === "shader") {
        patch.activeKind = "shader"
        patch.activeId = `shader:${preset.shaderPreset}`
      }
    }
    this.config = saveConfig(mergeConfigPatch(this.config, patch), this.paths)
    this.events.onStateChanged?.({ config: this.config, preset })
    return { ok: true, config: this.config, preset }
  }

  public deletePreset(id: string) {
    const target = this.customPresets.find((p) => p.id === id)
    if (!target) return { ok: false, error: "Custom preset not found." }
    this.customPresets = this.customPresets.filter((p) => p.id !== id)
    saveCustomPresets(this.customPresets, this.paths)
    this.events.onStateChanged?.({ presets: this.allPresets() })
    return { ok: true, presets: this.allPresets() }
  }

  public exportPreset(name = DEFAULT_EXPORT_PRESET_NAME, description = "") {
    const envelope = sanitizePresetForExport(this.config, name, description)
    return { ok: true, json: JSON.stringify(envelope, null, 2), preset: envelope }
  }

  public importPreset(jsonText: string) {
    const parsed = parseImportedPreset(jsonText)
    if (!parsed.ok) return { ok: false, error: parsed.error }
    this.customPresets = [...this.customPresets, parsed.preset]
    saveCustomPresets(this.customPresets, this.paths)
    this.events.onStateChanged?.({ presets: this.allPresets() })
    return { ok: true, preset: parsed.preset, presets: this.allPresets() }
  }

  public resetDefaults() {
    this.videoBridge.stop()
    this.config = saveConfig(createDefaultConfig(), this.paths)
    this.events.onStateChanged?.({ config: this.config })
    return { ok: true, config: this.config }
  }

  public formatStatusSummary(): string {
    const c = this.config
    const counts = computeCounts(this.items)
    return [
      DISPLAY_NAME,
      `Status: ${c.enabled ? (c.paused ? "paused" : "enabled") : "disabled"}`,
      `Active: ${c.activeId} (${c.activeKind})`,
      `Region: ${c.appearance.region} | Mode: ${c.appearance.compositeMode}`,
      `Opacity: ${Math.round(c.appearance.opacity * 100)}% | Blur: ${c.appearance.blur} | TextGuard: ${Math.round(c.appearance.textProtection * 100)}%`,
      `Library: ${counts.total} total (${counts.shader} shaders, ${counts.image} images, ${counts.video + counts.weVideo} videos, ${counts.weScenePreview} WE previews)`,
      `Steam roots: ${this.steamRoots.length} | ffmpeg: ${this.videoBridge.isAvailable() ? "available" : "missing"}`,
    ].join("\n")
  }

  public dispose(): void {
    this.videoBridge.stop()
  }
}
