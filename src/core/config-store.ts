import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import {
  createDefaultConfig,
  normalizeAppearance,
  normalizeConfig,
  normalizePerformance,
  type PresetRecord,
  type WallpaperConfig,
  type WallpaperItem,
} from "./schema.js"

export interface ConfigStorePaths {
  dataDir: string
  configFile: string
  presetsFile: string
  libraryCacheFile: string
  importsDir: string
  thumbsDir: string
}

export interface LibraryCache {
  scannedAt: number
  steamRoots: string[]
  items: WallpaperItem[]
}

export function resolveDataDir(env: NodeJS.ProcessEnv = process.env): string {
  const xdg = env.XDG_DATA_HOME?.trim()
  if (xdg) return path.join(xdg, "opencode", "aegis-wallpaper-engine")

  if (process.platform === "win32") {
    const localAppData = env.LOCALAPPDATA?.trim()
    if (localAppData) return path.join(localAppData, "opencode", "aegis-wallpaper-engine")
    const appData = env.APPDATA?.trim()
    if (appData) return path.join(appData, "opencode", "aegis-wallpaper-engine")
  }

  return path.join(os.homedir(), ".local", "share", "opencode", "aegis-wallpaper-engine")
}

export function buildStorePaths(dataDir: string = resolveDataDir()): ConfigStorePaths {
  return {
    dataDir,
    configFile: path.join(dataDir, "config.json"),
    presetsFile: path.join(dataDir, "presets.json"),
    libraryCacheFile: path.join(dataDir, "library-cache.json"),
    importsDir: path.join(dataDir, "imports"),
    thumbsDir: path.join(dataDir, "thumbs"),
  }
}

function ensureDir(dirPath: string): void {
  if (!fs.existsSync(dirPath)) {
    fs.mkdirSync(dirPath, { recursive: true })
  }
}

export function writeJsonAtomic(filePath: string, data: unknown): void {
  const dir = path.dirname(filePath)
  ensureDir(dir)
  const json = `${JSON.stringify(data, null, 2)}\n`
  const tmpPath = `${filePath}.${process.pid}.${Date.now()}.tmp`
  fs.writeFileSync(tmpPath, json, { encoding: "utf8" })
  try {
    fs.renameSync(tmpPath, filePath)
  } catch {
    // Fallback for transient Windows rename locks
    fs.copyFileSync(tmpPath, filePath)
    fs.unlinkSync(tmpPath)
  }
}

function readJsonSafe(filePath: string): { ok: true; data: unknown } | { ok: false; missing: boolean; corruptBackup?: string } {
  if (!fs.existsSync(filePath)) return { ok: false, missing: true }
  try {
    const raw = fs.readFileSync(filePath, "utf8").replace(/^\uFEFF/, "")
    return { ok: true, data: JSON.parse(raw) }
  } catch {
    const stamp = new Date().toISOString().replace(/[:.]/g, "-")
    const parsed = path.parse(filePath)
    const backupPath = path.join(parsed.dir, `${parsed.name}.corrupt-${stamp}${parsed.ext}`)
    try {
      fs.copyFileSync(filePath, backupPath)
    } catch {
      return { ok: false, missing: false }
    }
    return { ok: false, missing: false, corruptBackup: backupPath }
  }
}

export function loadConfig(paths: ConfigStorePaths = buildStorePaths()): {
  config: WallpaperConfig
  recoveredFromCorrupt?: string
} {
  ensureDir(paths.dataDir)
  const res = readJsonSafe(paths.configFile)
  if (!res.ok) {
    const defaults = createDefaultConfig()
    if (!res.missing) {
      writeJsonAtomic(paths.configFile, defaults)
      return { config: defaults, recoveredFromCorrupt: res.corruptBackup }
    }
    return { config: defaults }
  }
  return { config: normalizeConfig(res.data) }
}

export function saveConfig(config: WallpaperConfig, paths: ConfigStorePaths = buildStorePaths()): WallpaperConfig {
  const normalized = normalizeConfig(config)
  writeJsonAtomic(paths.configFile, normalized)
  return normalized
}

export function loadCustomPresets(paths: ConfigStorePaths = buildStorePaths()): PresetRecord[] {
  const res = readJsonSafe(paths.presetsFile)
  if (!res.ok || !Array.isArray(res.data)) return []
  const defaults = createDefaultConfig()
  const out: PresetRecord[] = []
  const seen = new Set<string>()
  for (const raw of res.data) {
    if (!raw || typeof raw !== "object") continue
    const r = raw as Record<string, unknown>
    if (typeof r.id !== "string" || !r.id || seen.has(r.id)) continue
    if (typeof r.name !== "string" || !r.name.trim()) continue
    seen.add(r.id)
    out.push({
      id: r.id,
      name: r.name.trim().slice(0, 80),
      description: typeof r.description === "string" ? r.description.trim().slice(0, 240) : "",
      builtIn: false,
      activeKind: r.activeKind === "shader" ? "shader" : undefined,
      shaderPreset: typeof r.shaderPreset === "string" ? (r.shaderPreset as PresetRecord["shaderPreset"]) : undefined,
      appearance: normalizeAppearance(r.appearance, defaults.appearance),
      performance: r.performance ? normalizePerformance(r.performance, defaults.performance) : undefined,
      createdAt: typeof r.createdAt === "number" && Number.isFinite(r.createdAt) ? r.createdAt : Date.now(),
    })
  }
  return out
}

export function saveCustomPresets(presets: PresetRecord[], paths: ConfigStorePaths = buildStorePaths()): void {
  const clean = presets.filter((p) => !p.builtIn)
  writeJsonAtomic(paths.presetsFile, clean)
}

export function loadLibraryCache(paths: ConfigStorePaths = buildStorePaths()): LibraryCache | null {
  const res = readJsonSafe(paths.libraryCacheFile)
  if (!res.ok || !res.data || typeof res.data !== "object") return null
  const r = res.data as Record<string, unknown>
  if (!Array.isArray(r.items)) return null
  return {
    scannedAt: typeof r.scannedAt === "number" ? r.scannedAt : 0,
    steamRoots: Array.isArray(r.steamRoots) ? r.steamRoots.filter((s): s is string => typeof s === "string") : [],
    items: r.items as WallpaperItem[],
  }
}

export function saveLibraryCache(cache: LibraryCache, paths: ConfigStorePaths = buildStorePaths()): void {
  writeJsonAtomic(paths.libraryCacheFile, cache)
}

export interface PruneCacheResult {
  removedFiles: number
  freedBytes: number
  remainingBytes: number
  remainingFiles: number
}

/**
 * Keeps `thumbsDir` strictly bounded by removing stale v1 scene extracts (`scene-<hex>.*`
 * superseded by `scene-v2-*`) and evicting oldest files (LRU by mtime) beyond `maxBytes` / `maxFiles`.
 */
export function pruneDiskCache(
  thumbsDir: string,
  options: { maxBytes?: number; maxFiles?: number } = {},
): PruneCacheResult {
  const maxBytes = options.maxBytes ?? 48 * 1024 * 1024
  const maxFiles = options.maxFiles ?? 300
  if (!fs.existsSync(thumbsDir)) {
    return { removedFiles: 0, freedBytes: 0, remainingBytes: 0, remainingFiles: 0 }
  }

  let removedFiles = 0
  let freedBytes = 0
  const kept: Array<{ full: string; size: number; mtimeMs: number }> = []

  let names: string[]
  try {
    names = fs.readdirSync(thumbsDir)
  } catch {
    return { removedFiles: 0, freedBytes: 0, remainingBytes: 0, remainingFiles: 0 }
  }

  for (const name of names) {
    const full = path.join(thumbsDir, name)
    let st: fs.Stats
    try {
      st = fs.statSync(full)
    } catch {
      continue
    }
    if (!st.isFile()) continue
    // Remove superseded v1 scene extractions (`scene-<8hex>.<ext>`, not `scene-v2-...`)
    const isStaleV1Scene = /^scene-[0-9a-f]{8}\.(png|jpe?g|webp)$/i.test(name)
    if (isStaleV1Scene) {
      try {
        fs.unlinkSync(full)
        removedFiles += 1
        freedBytes += st.size
        continue
      } catch {
        // keep if locked
      }
    }
    kept.push({ full, size: st.size, mtimeMs: st.mtimeMs })
  }

  kept.sort((a, b) => b.mtimeMs - a.mtimeMs) // newest first
  let totalBytes = 0
  let remainingFiles = 0

  for (const entry of kept) {
    if (remainingFiles >= maxFiles || totalBytes + entry.size > maxBytes) {
      try {
        fs.unlinkSync(entry.full)
        removedFiles += 1
        freedBytes += entry.size
        continue
      } catch {
        // keep if locked
      }
    }
    totalBytes += entry.size
    remainingFiles += 1
  }

  return { removedFiles, freedBytes, remainingBytes: totalBytes, remainingFiles }
}
