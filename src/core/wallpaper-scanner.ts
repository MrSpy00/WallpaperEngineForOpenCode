import { spawnSync } from "node:child_process"
import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import { STEAM_APP_ID } from "./meta.js"
import { getBuiltInShaderItems, type WallpaperItem, type WallpaperSourceKind } from "./schema.js"

export const IMAGE_EXTENSIONS = new Set([
  ".png",
  ".jpg",
  ".jpeg",
  ".webp",
  ".gif",
  ".apng",
  ".avif",
  ".bmp",
  ".svg",
])

export const VIDEO_EXTENSIONS = new Set([".mp4", ".webm", ".mkv", ".mov", ".m4v"])

export const MAX_CUSTOM_FOLDER_ITEMS = 500
export const MAX_SCAN_DEPTH = 3

const SKIP_DIR_NAMES = new Set([
  "node_modules",
  ".git",
  ".hg",
  ".svn",
  "__pycache__",
  ".cache",
  "$RECYCLE.BIN",
  "System Volume Information",
])

export interface ScanResult {
  steamRoots: string[]
  items: WallpaperItem[]
  counts: {
    total: number
    shader: number
    image: number
    video: number
    weVideo: number
    weScenePreview: number
    url: number
  }
  scannedAt: number
}

export function isPathWithinAllowedRoots(targetPath: string, allowedRoots: readonly string[]): boolean {
  if (!targetPath || typeof targetPath !== "string" || targetPath.includes("\0")) return false
  if (allowedRoots.length === 0) return false
  let resolvedTarget: string
  try {
    resolvedTarget = fs.existsSync(targetPath)
      ? fs.realpathSync(targetPath)
      : path.resolve(targetPath)
  } catch {
    return false
  }
  const normTarget = process.platform === "win32" ? resolvedTarget.toLowerCase() : resolvedTarget
  for (const root of allowedRoots) {
    if (!root || typeof root !== "string") continue
    let resolvedRoot: string
    try {
      resolvedRoot = fs.existsSync(root) ? fs.realpathSync(root) : path.resolve(root)
    } catch {
      continue
    }
    const normRoot = process.platform === "win32" ? resolvedRoot.toLowerCase() : resolvedRoot
    const withSep = normRoot.endsWith(path.sep) ? normRoot : `${normRoot}${path.sep}`
    if (normTarget === normRoot || normTarget.startsWith(withSep)) {
      return true
    }
  }
  return false
}

/**
 * Pure parser for Steam's libraryfolders.vdf (KeyValues text format).
 * Extracts every quoted "path" value and unescapes backslashes.
 */
export function parseLibraryFoldersVdf(content: string): string[] {
  if (typeof content !== "string" || content.length === 0) return []
  const cleaned = content.replace(/^\uFEFF/, "")
  const results: string[] = []
  const seen = new Set<string>()
  const re = /"path"\s+"((?:[^"\\]|\\.)*)"/gi
  let match: RegExpExecArray | null
  while ((match = re.exec(cleaned)) !== null) {
    const raw = match[1].replace(/\\\\/g, "\\").replace(/\\"/g, '"').trim()
    if (!raw) continue
    const key = process.platform === "win32" ? raw.toLowerCase() : raw
    if (!seen.has(key)) {
      seen.add(key)
      results.push(raw)
    }
  }
  return results
}

function readWindowsSteamRegistryPath(): string | null {
  if (process.platform !== "win32") return null
  try {
    const res = spawnSync(
      "reg",
      ["query", "HKCU\\Software\\Valve\\Steam", "/v", "SteamPath"],
      { encoding: "utf8", timeout: 2500, windowsHide: true },
    )
    if (res.status === 0 && typeof res.stdout === "string") {
      const m = /SteamPath\s+REG_SZ\s+(.+)/i.exec(res.stdout)
      if (m && m[1]) return path.normalize(m[1].trim())
    }
  } catch {
    // ignore
  }
  return null
}

function getCandidateSteamBaseDirs(env: NodeJS.ProcessEnv = process.env): string[] {
  const candidates: string[] = []
  if (process.platform === "win32") {
    const regSteam = readWindowsSteamRegistryPath()
    if (regSteam) candidates.push(regSteam)
    const pf86 = env["ProgramFiles(x86)"]
    const pf = env.ProgramFiles
    if (pf86) candidates.push(path.join(pf86, "Steam"))
    if (pf) candidates.push(path.join(pf, "Steam"))
    for (const code of "CDEFGHIJKLMNOPQRSTUVWXYZ") {
      const driveRoot = `${code}:\\`
      if (fs.existsSync(driveRoot)) {
        candidates.push(`${driveRoot}SteamLibrary`)
        candidates.push(`${driveRoot}Steam`)
        candidates.push(`${driveRoot}Program Files (x86)\\Steam`)
      }
    }
  } else if (process.platform === "darwin") {
    candidates.push(path.join(os.homedir(), "Library", "Application Support", "Steam"))
  } else {
    candidates.push(path.join(os.homedir(), ".local", "share", "Steam"))
    candidates.push(path.join(os.homedir(), ".steam", "steam"))
    candidates.push(path.join(os.homedir(), ".var", "app", "com.valvesoftware.Steam", ".local", "share", "Steam"))
  }
  return candidates
}

export function discoverSteamRoots(env: NodeJS.ProcessEnv = process.env): string[] {
  const seen = new Set<string>()
  const roots: string[] = []

  const addRoot = (candidate: string) => {
    if (!candidate) return
    const resolved = path.resolve(candidate)
    const key = process.platform === "win32" ? resolved.toLowerCase() : resolved
    if (seen.has(key)) return
    if (fs.existsSync(path.join(resolved, "steamapps"))) {
      seen.add(key)
      roots.push(resolved)
    }
  }

  for (const base of getCandidateSteamBaseDirs(env)) {
    addRoot(base)
    const vdf = path.join(base, "steamapps", "libraryfolders.vdf")
    if (fs.existsSync(vdf)) {
      try {
        const text = fs.readFileSync(vdf, "utf8")
        for (const extra of parseLibraryFoldersVdf(text)) {
          addRoot(extra)
        }
      } catch {
        // Ignore unreadable VDF
      }
    }
  }
  return roots
}

export function parseProjectJsonSafe(rawText: string): Record<string, unknown> | null {
  if (typeof rawText !== "string") return null
  const stripped = rawText
    .replace(/^\uFEFF/, "")
    // Strip trailing commas before } or ] (common in older WE project.json files)
    .replace(/,(\s*[}\]])/g, "$1")
  try {
    const parsed = JSON.parse(stripped)
    return parsed && typeof parsed === "object" && !Array.isArray(parsed)
      ? (parsed as Record<string, unknown>)
      : null
  } catch {
    return null
  }
}

function scanWallpaperEngineProjectsDir(
  projectsDir: string,
  source: "steam-workshop" | "steam-default" | "steam-myprojects",
  seenIds: Set<string>,
  out: WallpaperItem[],
): void {
  if (!fs.existsSync(projectsDir)) return
  let entries: fs.Dirent[]
  try {
    entries = fs.readdirSync(projectsDir, { withFileTypes: true })
  } catch {
    return
  }

  for (const entry of entries) {
    if (!entry.isDirectory()) continue
    const projectDir = path.join(projectsDir, entry.name)
    const manifestPath = path.join(projectDir, "project.json")
    if (!fs.existsSync(manifestPath)) continue

    let raw: string
    try {
      raw = fs.readFileSync(manifestPath, "utf8")
    } catch {
      continue
    }
    const meta = parseProjectJsonSafe(raw)
    if (!meta) continue

    const title = typeof meta.title === "string" && meta.title.trim().length > 0
      ? meta.title.trim()
      : entry.name
    const rawType = typeof meta.type === "string" ? meta.type.trim().toLowerCase() : "scene"
    const fileRel = typeof meta.file === "string" ? meta.file.trim() : ""
    const previewRel = typeof meta.preview === "string" ? meta.preview.trim() : ""
    const workshopId = typeof meta.workshopid === "string"
      ? meta.workshopid.trim()
      : source === "steam-workshop"
        ? entry.name
        : undefined
    const tags = Array.isArray(meta.tags)
      ? meta.tags.filter((t): t is string => typeof t === "string" && t.trim().length > 0)
      : []
    const contentRating = typeof meta.contentrating === "string" ? meta.contentrating : undefined

    const fileCandidate = fileRel ? path.resolve(projectDir, fileRel) : ""
    const previewCandidate = previewRel ? path.resolve(projectDir, previewRel) : ""
    const hasSafeFile = fileCandidate !== "" && isPathWithinAllowedRoots(fileCandidate, [projectDir]) && fs.existsSync(fileCandidate)
    const hasSafePreview = previewCandidate !== "" && isPathWithinAllowedRoots(previewCandidate, [projectDir]) && fs.existsSync(previewCandidate)

    let kind: WallpaperSourceKind | null = null
    let primaryPath: string | undefined
    let previewPath: string | undefined = hasSafePreview ? previewCandidate : undefined

    const fileExt = hasSafeFile ? path.extname(fileCandidate).toLowerCase() : ""
    if (rawType === "video" && hasSafeFile && VIDEO_EXTENSIONS.has(fileExt)) {
      kind = "we-video"
      primaryPath = fileCandidate
    } else if (hasSafeFile && IMAGE_EXTENSIONS.has(fileExt)) {
      kind = "image"
      primaryPath = fileCandidate
      if (!previewPath) previewPath = fileCandidate
    } else if (hasSafePreview && IMAGE_EXTENSIONS.has(path.extname(previewCandidate).toLowerCase())) {
      kind = "we-scene-preview"
      primaryPath = previewCandidate
    } else if (hasSafeFile && VIDEO_EXTENSIONS.has(fileExt)) {
      kind = "we-video"
      primaryPath = fileCandidate
    }

    if (!kind || !primaryPath) continue

    const idPrefix = source === "steam-workshop" ? "we-ws" : source === "steam-default" ? "we-def" : "we-my"
    const id = `${idPrefix}:${entry.name}`
    if (seenIds.has(id)) continue
    seenIds.add(id)

    let sizeBytes: number | undefined
    try {
      sizeBytes = fs.statSync(primaryPath).size
    } catch {
      sizeBytes = undefined
    }

    const item: WallpaperItem = {
      id,
      title,
      kind,
      source,
      filePath: primaryPath,
      originalType: rawType,
      tags: Array.from(new Set(["wallpaper-engine", rawType, ...tags])),
      addedAt: Date.now(),
    }
    if (previewPath !== undefined) item.previewPath = previewPath
    if (workshopId !== undefined) item.workshopId = workshopId
    if (contentRating !== undefined) item.contentRating = contentRating
    if (sizeBytes !== undefined) item.sizeBytes = sizeBytes
    out.push(item)
  }
}

function scanCustomFolderRecursive(
  rootDir: string,
  currentDir: string,
  depth: number,
  seenPaths: Set<string>,
  out: WallpaperItem[],
  budget: { remaining: number },
): void {
  if (depth > MAX_SCAN_DEPTH || budget.remaining <= 0) return
  let entries: fs.Dirent[]
  try {
    entries = fs.readdirSync(currentDir, { withFileTypes: true })
  } catch {
    return
  }

  for (const entry of entries) {
    if (budget.remaining <= 0) return
    const full = path.join(currentDir, entry.name)
    if (entry.isDirectory()) {
      if (SKIP_DIR_NAMES.has(entry.name) || entry.name.startsWith(".")) continue
      scanCustomFolderRecursive(rootDir, full, depth + 1, seenPaths, out, budget)
      continue
    }
    if (!entry.isFile()) continue
    const ext = path.extname(entry.name).toLowerCase()
    const isImage = IMAGE_EXTENSIONS.has(ext)
    const isVideo = VIDEO_EXTENSIONS.has(ext)
    if (!isImage && !isVideo) continue
    if (!isPathWithinAllowedRoots(full, [rootDir])) continue

    const normKey = process.platform === "win32" ? full.toLowerCase() : full
    if (seenPaths.has(normKey)) continue
    seenPaths.add(normKey)

    let sizeBytes: number | undefined
    try {
      sizeBytes = fs.statSync(full).size
    } catch {
      continue
    }

    const baseName = path.basename(entry.name, ext)
    const hash = stableShortHash(normKey)
    const customItem: WallpaperItem = {
      id: `folder:${hash}`,
      title: baseName,
      kind: isVideo ? "video" : "image",
      source: "custom-folder",
      filePath: full,
      tags: ["custom-folder", isVideo ? "video" : "image"],
      addedAt: Date.now(),
    }
    if (isImage) customItem.previewPath = full
    if (sizeBytes !== undefined) customItem.sizeBytes = sizeBytes
    out.push(customItem)
    budget.remaining -= 1
  }
}

export function stableShortHash(input: string): string {
  let h = 2166136261
  for (let i = 0; i < input.length; i += 1) {
    h ^= input.charCodeAt(i)
    h = Math.imul(h, 16777619)
  }
  return (h >>> 0).toString(16).padStart(8, "0")
}

export function computeCounts(items: readonly WallpaperItem[]): ScanResult["counts"] {
  const counts: ScanResult["counts"] = {
    total: items.length,
    shader: 0,
    image: 0,
    video: 0,
    weVideo: 0,
    weScenePreview: 0,
    url: 0,
  }
  for (const item of items) {
    if (item.kind === "shader") counts.shader += 1
    else if (item.kind === "image") counts.image += 1
    else if (item.kind === "video") counts.video += 1
    else if (item.kind === "we-video") counts.weVideo += 1
    else if (item.kind === "we-scene-preview") counts.weScenePreview += 1
    else if (item.kind === "url") counts.url += 1
  }
  return counts
}

export interface ScanOptions {
  steamRoots?: string[]
  customFolders?: string[]
  importedItems?: WallpaperItem[]
  includeBuiltInShaders?: boolean
}

export function scanAllWallpapers(options: ScanOptions = {}): ScanResult {
  const steamRoots = options.steamRoots ?? discoverSteamRoots()
  const items: WallpaperItem[] = []
  const seenIds = new Set<string>()
  const seenPaths = new Set<string>()

  if (options.includeBuiltInShaders !== false) {
    for (const shader of getBuiltInShaderItems()) {
      seenIds.add(shader.id)
      items.push(shader)
    }
  }

  for (const imported of options.importedItems ?? []) {
    if (seenIds.has(imported.id)) continue
    seenIds.add(imported.id)
    if (imported.filePath) {
      seenPaths.add(process.platform === "win32" ? imported.filePath.toLowerCase() : imported.filePath)
    }
    items.push(imported)
  }

  for (const root of steamRoots) {
    const workshopDir = path.join(root, "steamapps", "workshop", "content", STEAM_APP_ID)
    scanWallpaperEngineProjectsDir(workshopDir, "steam-workshop", seenIds, items)

    const defaultDir = path.join(root, "steamapps", "common", "wallpaper_engine", "projects", "defaultprojects")
    scanWallpaperEngineProjectsDir(defaultDir, "steam-default", seenIds, items)

    const myDir = path.join(root, "steamapps", "common", "wallpaper_engine", "projects", "myprojects")
    scanWallpaperEngineProjectsDir(myDir, "steam-myprojects", seenIds, items)
  }

  const budget = { remaining: MAX_CUSTOM_FOLDER_ITEMS }
  for (const folder of options.customFolders ?? []) {
    if (!folder || !fs.existsSync(folder)) continue
    scanCustomFolderRecursive(folder, folder, 0, seenPaths, items, budget)
  }

  return {
    steamRoots,
    items,
    counts: computeCounts(items),
    scannedAt: Date.now(),
  }
}
