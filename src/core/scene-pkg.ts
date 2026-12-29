import { spawnSync } from "node:child_process"
import fs from "node:fs"
import path from "node:path"
import { detectFfmpegPath } from "./video-bridge.js"

const MAX_PKG_BYTES = 256 * 1024 * 1024 // 256 MiB archive read safety cap
const MAX_LZ4_OUTPUT_BYTES = 64 * 1024 * 1024 // 64 MiB decompressed texture cap

const PNG_SIG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])
const JPG_SIG = Buffer.from([0xff, 0xd8, 0xff])
const RIFF_SIG = Buffer.from("RIFF")
const WEBP_SIG = Buffer.from("WEBP")

const SKIP_TEX_RE = /\/(masks|effects|particles)\/|_mask|_normal|_depth|_alpha|_rough|_metal|_ao|_emit|_glow|_lut|waterflow|waterwaves|noise|spark|dust|cloud_mask|vignette|circle|dot|flare/i
const BG_NAME_RE = /(background|\bbg\b|back|wallpaper|backdrop|scene|sky|main|base)/i

export interface PkgEntry {
  name: string
  offset: number
  length: number
}

export interface ParsedPkg {
  version: string
  entries: PkgEntry[]
  dataStart: number
  buffer: Buffer
}

export interface ExtractedSceneImage {
  path: string
  mime: string
  width: number
  height: number
  sourceEntry: string
  sizeBytes: number
}

/**
 * Pure TypeScript LZ4 block decompressor with strict bounds checks.
 * Used for Steam Wallpaper Engine TEXB0002/0003/0004 raw RGBA8888 textures.
 */
export function decompressLz4Block(src: Buffer, expectedSize: number): Buffer | null {
  if (!Number.isInteger(expectedSize) || expectedSize <= 0 || expectedSize > MAX_LZ4_OUTPUT_BYTES) {
    return null
  }
  const dst = Buffer.allocUnsafe(expectedSize)
  let s = 0
  let d = 0
  const sLen = src.length

  while (s < sLen) {
    const token = src[s++]
    let litLen = token >> 4
    if (litLen === 15) {
      let extra = 255
      while (extra === 255 && s < sLen) {
        extra = src[s++]
        litLen += extra
      }
    }
    if (s + litLen > sLen || d + litLen > expectedSize) return null
    src.copy(dst, d, s, s + litLen)
    s += litLen
    d += litLen

    if (s >= sLen) break
    if (s + 2 > sLen) return null
    const matchOffset = src[s] | (src[s + 1] << 8)
    s += 2
    if (matchOffset === 0 || matchOffset > d) return null

    let matchLen = (token & 0x0f) + 4
    if ((token & 0x0f) === 15) {
      let extra = 255
      while (extra === 255 && s < sLen) {
        extra = src[s++]
        matchLen += extra
      }
    }
    if (d + matchLen > expectedSize) return null
    let mPos = d - matchOffset
    for (let i = 0; i < matchLen; i += 1) {
      dst[d++] = dst[mPos++]
    }
  }
  return d === expectedSize ? dst : null
}

function readCString(buf: Buffer, offset: number): { value: string; next: number } | null {
  if (offset >= buf.length) return null
  const end = buf.indexOf(0, offset)
  if (end < 0 || end - offset > 64) return null
  return { value: buf.subarray(offset, end).toString("ascii"), next: end + 1 }
}

function readFileRange(fd: number, offset: number, length: number): Buffer | null {
  if (offset < 0 || length <= 0 || length > MAX_PKG_BYTES) return null
  const buf = Buffer.allocUnsafe(length)
  let total = 0
  while (total < length) {
    const n = fs.readSync(fd, buf, total, length - total, offset + total)
    if (n <= 0) break
    total += n
  }
  return total === length ? buf : buf.subarray(0, total)
}

interface PkgIndex {
  version: string
  entries: PkgEntry[]
  dataStart: number
  fileSize: number
}

function parsePkgIndexFromFd(fd: number, fileSize: number): PkgIndex | null {
  const headLen = Math.min(fileSize, 1024 * 1024) // Up to 1 MiB header cap
  const head = readFileRange(fd, 0, headLen)
  if (!head || head.length < 16) return null

  let o = 0
  const verLen = head.readUInt32LE(o)
  o += 4
  if (verLen < 4 || verLen > 32 || o + verLen + 4 > head.length) return null
  const version = head.subarray(o, o + verLen).toString("ascii")
  o += verLen
  if (!version.startsWith("PKGV")) return null

  const count = head.readUInt32LE(o)
  o += 4
  if (count === 0 || count > 20_000) return null

  const entries: PkgEntry[] = []
  for (let i = 0; i < count; i += 1) {
    if (o + 4 > head.length) return null
    const nameLen = head.readUInt32LE(o)
    o += 4
    if (nameLen === 0 || nameLen > 512 || o + nameLen + 8 > head.length) return null
    const name = head.subarray(o, o + nameLen).toString("utf8")
    o += nameLen
    const offset = head.readUInt32LE(o)
    o += 4
    const length = head.readUInt32LE(o)
    o += 4
    entries.push({ name, offset, length })
  }

  const dataStart = o
  const validEntries = entries.filter((e) => {
    const start = dataStart + e.offset
    return start >= dataStart && e.length > 0 && start + e.length <= fileSize
  })
  return { version, entries: validEntries, dataStart, fileSize }
}

/**
 * Parses a Wallpaper Engine `scene.pkg` (PKGV0001..PKGV0024+) directory header and loads buffer.
 */
export function parseScenePkg(pkgPath: string): ParsedPkg | null {
  let stat: fs.Stats
  try {
    stat = fs.statSync(pkgPath)
  } catch {
    return null
  }
  if (!stat.isFile() || stat.size < 16 || stat.size > MAX_PKG_BYTES) return null

  let fd: number | null = null
  try {
    fd = fs.openSync(pkgPath, "r")
    const index = parsePkgIndexFromFd(fd, stat.size)
    if (!index) return null
    const buffer = readFileRange(fd, 0, stat.size)
    if (!buffer || buffer.length !== stat.size) return null
    return { version: index.version, entries: index.entries, dataStart: index.dataStart, buffer }
  } catch {
    return null
  } finally {
    if (fd !== null) {
      try { fs.closeSync(fd) } catch { /* ignore */ }
    }
  }
}

interface TexHeader {
  format: number
  texWidth: number
  texHeight: number
  imgWidth: number
  imgHeight: number
  freeImageFormat: number
  isVideoMp4: boolean
  isLz4: boolean
  decompSize: number
  payloadOffset: number
  mipBytes: number
  payload: Buffer
}

function parseTexHeader(raw: Buffer, totalEntryLen: number = raw.length): TexHeader | null {
  const v = readCString(raw, 0)
  if (!v || !v.value.startsWith("TEXV")) return null
  const info = readCString(raw, v.next)
  if (!info || !info.value.startsWith("TEXI")) return null
  let p = info.next
  if (p + 28 > raw.length) return null

  const format = raw.readInt32LE(p); p += 4
  /* flags */ p += 4
  const texWidth = raw.readInt32LE(p); p += 4
  const texHeight = raw.readInt32LE(p); p += 4
  const imgWidth = raw.readInt32LE(p); p += 4
  const imgHeight = raw.readInt32LE(p); p += 4
  /* unk */ p += 4

  if (texWidth <= 0 || texHeight <= 0 || imgWidth <= 0 || imgHeight <= 0) return null
  if (texWidth > 16384 || texHeight > 16384 || imgWidth > texWidth || imgHeight > texHeight) return null

  const bTag = readCString(raw, p)
  if (!bTag || !bTag.value.startsWith("TEXB")) return null
  p = bTag.next
  if (p + 8 > raw.length) return null

  const imgCount = raw.readInt32LE(p); p += 4
  if (imgCount <= 0 || imgCount > 256) return null

  let freeImageFormat = -1
  if (bTag.value === "TEXB0003" || bTag.value === "TEXB0004") {
    if (p + 4 > raw.length) return null
    freeImageFormat = raw.readInt32LE(p); p += 4
  }
  let isVideoMp4 = false
  if (bTag.value === "TEXB0004") {
    if (p + 4 > raw.length) return null
    isVideoMp4 = raw.readInt32LE(p) === 1; p += 4
  }

  if (p + 4 > raw.length) return null
  const mipCount = raw.readInt32LE(p); p += 4
  if (mipCount <= 0 || mipCount > 32) return null

  // Mip 0 header
  if (p + 8 > raw.length) return null
  /* mipW */ p += 4
  /* mipH */ p += 4
  let isLz4 = false
  let decompSize = 0
  if (bTag.value !== "TEXB0001") {
    if (p + 8 > raw.length) return null
    isLz4 = raw.readInt32LE(p) === 1; p += 4
    decompSize = raw.readInt32LE(p); p += 4
  }
  if (p + 4 > raw.length) return null
  const mipBytes = raw.readInt32LE(p); p += 4
  if (mipBytes <= 0 || p + mipBytes > totalEntryLen) return null

  return {
    format,
    texWidth,
    texHeight,
    imgWidth,
    imgHeight,
    freeImageFormat,
    isVideoMp4,
    isLz4,
    decompSize,
    payloadOffset: p,
    mipBytes,
    payload: raw.subarray(p, Math.min(raw.length, p + mipBytes)),
  }
}

function detectEmbeddedImage(payload: Buffer): { ext: string; mime: string } | null {
  if (payload.length >= 3 && payload.subarray(0, 3).equals(JPG_SIG)) {
    return { ext: ".jpg", mime: "image/jpeg" }
  }
  if (payload.length >= 8 && payload.subarray(0, 8).equals(PNG_SIG)) {
    return { ext: ".png", mime: "image/png" }
  }
  if (payload.length >= 12 && payload.subarray(0, 4).equals(RIFF_SIG) && payload.subarray(8, 12).equals(WEBP_SIG)) {
    return { ext: ".webp", mime: "image/webp" }
  }
  return null
}

function scoreCandidateEntry(entry: PkgEntry, hdr: TexHeader, preferredTexStem: string | null): number {
  const aspect = hdr.imgWidth / Math.max(1, hdr.imgHeight)
  const pixels = hdr.imgWidth * hdr.imgHeight
  // Ignore tiny icons, masks, or extreme strips
  if (hdr.imgWidth < 400 || hdr.imgHeight < 250) return -1
  if (aspect < 0.45 || aspect > 4.2) return -1

  let score = Math.min(pixels / 100_000, 100) // Favor high resolution (e.g. 4K = 82.9)
  const baseName = path.basename(entry.name, path.extname(entry.name)).toLowerCase()
  if (preferredTexStem && entry.name.toLowerCase().includes(preferredTexStem)) score += 120
  if (BG_NAME_RE.test(baseName)) score += 60
  // Prefer widescreen / portrait real wallpaper ratios over 1:1 square cutouts
  if (aspect >= 1.25 && aspect <= 2.4) score += 25
  if (aspect <= 0.8 && aspect >= 0.48) score += 18
  // Prefer embedded JPEG/WebP/PNG over raw RGBA (fast & full fidelity)
  if (detectEmbeddedImage(hdr.payload)) score += 30
  if (hdr.format === 0) score += 10
  return score
}

function findPreferredBackgroundTextureFromFd(fd: number, index: PkgIndex): string | null {
  const sceneEntry = index.entries.find((e) => e.name.toLowerCase() === "scene.json")
  if (!sceneEntry || sceneEntry.length > 2 * 1024 * 1024) return null
  try {
    const raw = readFileRange(fd, index.dataStart + sceneEntry.offset, sceneEntry.length)
    if (!raw) return null
    const scene = JSON.parse(raw.toString("utf8")) as { objects?: Array<Record<string, unknown>> }
    if (!Array.isArray(scene.objects)) return null

    // Find the first visible image object (typically the full background layer)
    for (const obj of scene.objects) {
      if (obj.visible === false) continue
      const img = obj.image
      if (typeof img !== "string" || !img.toLowerCase().startsWith("models/")) continue
      const matPath = img.replace(/^models\//i, "materials/").toLowerCase()
      const matEntry = index.entries.find((e) => e.name.toLowerCase() === matPath)
      if (!matEntry || matEntry.length > 256 * 1024) continue
      const mRaw = readFileRange(fd, index.dataStart + matEntry.offset, matEntry.length)
      if (!mRaw) continue
      const mat = JSON.parse(mRaw.toString("utf8")) as { passes?: Array<{ textures?: unknown[] }> }
      const texName = mat.passes?.[0]?.textures?.[0]
      if (typeof texName === "string" && texName.trim().length > 0 && !texName.startsWith("_")) {
        return texName.trim().toLowerCase()
      }
    }
  } catch {
    // ignore malformed scene.json
  }
  return null
}

function encodeRawRgbaToJpeg(
  rgba: Buffer,
  texWidth: number,
  texHeight: number,
  imgWidth: number,
  imgHeight: number,
  outPath: string,
  maxWidth: number,
): boolean {
  const ffmpeg = detectFfmpegPath()
  if (!ffmpeg) return false
  const expected = texWidth * texHeight * 4
  if (rgba.length < expected) return false

  const safeW = Math.max(320, Math.min(3840, Math.round(maxWidth)))
  const scaleExpr = `scale='if(gte(iw,ih),min(${safeW},iw),-2)':'if(gte(iw,ih),-2,min(${safeW},ih))'`
  const vf = imgWidth !== texWidth || imgHeight !== texHeight
    ? `crop=${imgWidth}:${imgHeight}:0:0,${scaleExpr}`
    : scaleExpr

  const res = spawnSync(
    ffmpeg,
    [
      "-hide_banner",
      "-loglevel",
      "error",
      "-y",
      "-f",
      "rawvideo",
      "-pix_fmt",
      "rgba",
      "-s",
      `${texWidth}x${texHeight}`,
      "-i",
      "pipe:0",
      "-frames:v",
      "1",
      "-vf",
      vf,
      "-q:v",
      "2",
      outPath,
    ],
    {
      input: rgba.subarray(0, expected),
      timeout: 12_000,
      windowsHide: true,
      maxBuffer: 16 * 1024 * 1024,
    },
  )
  return res.status === 0 && fs.existsSync(outPath) && fs.statSync(outPath).size > 0
}

/**
 * Decodes a 565 RGB color into [R, G, B] (0..255).
 */
function unpackRgb565(c: number): [number, number, number] {
  const r = (c >> 11) & 31
  const g = (c >> 5) & 63
  const b = c & 31
  return [(r << 3) | (r >> 2), (g << 2) | (g >> 4), (b << 3) | (b >> 2)]
}

/**
 * Pure TypeScript BC1 (DXT1), BC2 (DXT3), and BC3 (DXT5) block decoder to RGBA8888.
 * Supports Steam Wallpaper Engine texture formats: fmt=7 (DXT1), fmt=6 (DXT3), fmt=4 (DXT5).
 */
export function decodeDxtToRgba(
  src: Buffer,
  texWidth: number,
  texHeight: number,
  format: 4 | 6 | 7,
): Buffer | null {
  const blocksX = Math.ceil(texWidth / 4)
  const blocksY = Math.ceil(texHeight / 4)
  const blockSize = format === 7 ? 8 : 16
  if (src.length < blocksX * blocksY * blockSize) return null
  const outBytes = texWidth * texHeight * 4
  if (outBytes <= 0 || outBytes > MAX_LZ4_OUTPUT_BYTES) return null

  const out = Buffer.allocUnsafe(outBytes)
  const colors = new Uint8Array(16)
  const alphas = new Uint8Array(8)
  let p = 0

  for (let by = 0; by < blocksY; by += 1) {
    for (let bx = 0; bx < blocksX; bx += 1) {
      const alphaOff = p
      let colorOff = p
      if (format === 4 || format === 6) {
        colorOff = p + 8
      }
      if (format === 4) {
        const a0 = src[alphaOff]
        const a1 = src[alphaOff + 1]
        alphas[0] = a0
        alphas[1] = a1
        if (a0 > a1) {
          for (let i = 1; i <= 6; i += 1) alphas[i + 1] = Math.round(((7 - i) * a0 + i * a1) / 7)
        } else {
          for (let i = 1; i <= 4; i += 1) alphas[i + 1] = Math.round(((5 - i) * a0 + i * a1) / 5)
          alphas[6] = 0
          alphas[7] = 255
        }
      }

      const c0 = src.readUInt16LE(colorOff)
      const c1 = src.readUInt16LE(colorOff + 2)
      const [r0, g0, b0] = unpackRgb565(c0)
      const [r1, g1, b1] = unpackRgb565(c1)
      colors[0] = r0; colors[1] = g0; colors[2] = b0; colors[3] = 255
      colors[4] = r1; colors[5] = g1; colors[6] = b1; colors[7] = 255
      if (c0 > c1 || format !== 7) {
        colors[8] = (2 * r0 + r1) / 3
        colors[9] = (2 * g0 + g1) / 3
        colors[10] = (2 * b0 + b1) / 3
        colors[11] = 255
        colors[12] = (r0 + 2 * r1) / 3
        colors[13] = (g0 + 2 * g1) / 3
        colors[14] = (b0 + 2 * b1) / 3
        colors[15] = 255
      } else {
        colors[8] = (r0 + r1) >> 1
        colors[9] = (g0 + g1) >> 1
        colors[10] = (b0 + b1) >> 1
        colors[11] = 255
        colors[12] = 0; colors[13] = 0; colors[14] = 0; colors[15] = 0
      }

      const idxBits = src.readUInt32LE(colorOff + 4)
      // 48-bit alpha lookup for DXT5 (read as two 24-bit ints)
      const abLo = format === 4 ? (src[alphaOff + 2] | (src[alphaOff + 3] << 8) | (src[alphaOff + 4] << 16)) : 0
      const abHi = format === 4 ? (src[alphaOff + 5] | (src[alphaOff + 6] << 8) | (src[alphaOff + 7] << 16)) : 0

      for (let py = 0; py < 4; py += 1) {
        const y = by * 4 + py
        if (y >= texHeight) break
        for (let px = 0; px < 4; px += 1) {
          const x = bx * 4 + px
          if (x >= texWidth) break
          const pi = py * 4 + px
          const ci = ((idxBits >> (pi * 2)) & 3) * 4
          let a = colors[ci + 3]
          if (format === 4) {
            const bitPos = pi * 3
            const ai = bitPos < 24 ? (abLo >> bitPos) & 7 : (abHi >> (bitPos - 24)) & 7
            a = alphas[ai]
          } else if (format === 6) {
            const byte = src[alphaOff + (pi >> 1)]
            const nib = (pi & 1) === 0 ? byte & 0x0f : byte >> 4
            a = nib * 17
          }
          const o = (y * texWidth + x) * 4
          out[o] = colors[ci]
          out[o + 1] = colors[ci + 1]
          out[o + 2] = colors[ci + 2]
          out[o + 3] = a
        }
      }
      p += blockSize
    }
  }
  return out
}

/**
 * Fast, zero-dependency image header reader for JPEG, PNG, GIF, and WebP.
 * Returns { width, height } or null if unreadable.
 */
export function readImageDimensions(filePath: string): { width: number; height: number } | null {
  let fd: number | null = null
  try {
    fd = fs.openSync(filePath, "r")
    const buf = Buffer.alloc(65536)
    const read = fs.readSync(fd, buf, 0, buf.length, 0)
    if (read < 24) return null
    const slice = buf.subarray(0, read)
    // PNG
    if (slice.subarray(0, 8).equals(PNG_SIG)) {
      return { width: slice.readUInt32BE(16), height: slice.readUInt32BE(20) }
    }
    // GIF
    if (slice.subarray(0, 3).toString("ascii") === "GIF") {
      return { width: slice.readUInt16LE(6), height: slice.readUInt16LE(8) }
    }
    // WebP
    if (slice.subarray(0, 4).equals(RIFF_SIG) && slice.subarray(8, 12).equals(WEBP_SIG)) {
      const chunk = slice.subarray(12, 16).toString("ascii")
      if (chunk === "VP8X" && read >= 30) {
        const w = (slice[24] | (slice[25] << 8) | (slice[26] << 16)) + 1
        const h = (slice[27] | (slice[28] << 8) | (slice[29] << 16)) + 1
        return { width: w, height: h }
      }
      if (chunk === "VP8 " && read >= 30) {
        return { width: slice.readUInt16LE(26) & 0x3fff, height: slice.readUInt16LE(28) & 0x3fff }
      }
      if (chunk === "VP8L" && read >= 25) {
        const b = slice.readUInt32LE(21)
        return { width: (b & 0x3fff) + 1, height: ((b >> 14) & 0x3fff) + 1 }
      }
    }
    // JPEG
    if (slice.subarray(0, 3).equals(JPG_SIG)) {
      let i = 2
      while (i + 9 < read) {
        if (slice[i] !== 0xff) { i += 1; continue }
        const marker = slice[i + 1]
        if (marker === 0xd8 || marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) { i += 2; continue }
        if (marker === 0xd9 || marker === 0xda) break
        const segLen = slice.readUInt16BE(i + 2)
        if (segLen < 2) break
        if (
          marker === 0xc0 || marker === 0xc1 || marker === 0xc2 || marker === 0xc3 ||
          marker === 0xc5 || marker === 0xc6 || marker === 0xc7
        ) {
          return { width: slice.readUInt16BE(i + 7), height: slice.readUInt16BE(i + 5) }
        }
        i += 2 + segLen
      }
    }
  } catch {
    // ignore
  } finally {
    if (fd !== null) {
      try { fs.closeSync(fd) } catch { /* ignore */ }
    }
  }
  return null
}

/**
 * Extracts and disk-caches the highest-resolution background image from a Steam Wallpaper Engine
 * `scene.pkg` archive. Supports embedded JPEG/PNG/WebP, LZ4/raw RGBA8888, and BC1/BC2/BC3 (DXT1/3/5).
 */
export function extractSceneBackground(
  scenePkgPath: string,
  outDir: string,
  cacheKey: string,
  maxWidth = 2560,
): ExtractedSceneImage | null {
  if (!fs.existsSync(scenePkgPath)) return null
  if (!fs.existsSync(outDir)) {
    fs.mkdirSync(outDir, { recursive: true })
  }

  // Fast disk cache hit
  for (const [ext, mime] of [[".jpg", "image/jpeg"], [".png", "image/png"], [".webp", "image/webp"]] as const) {
    const cached = path.join(outDir, `${cacheKey}${ext}`)
    if (fs.existsSync(cached)) {
      try {
        const st = fs.statSync(cached)
        if (st.size > 1024) {
          const dims = readImageDimensions(cached)
          return {
            path: cached,
            mime,
            width: dims?.width ?? 0,
            height: dims?.height ?? 0,
            sourceEntry: "cache",
            sizeBytes: st.size,
          }
        }
      } catch {
        // continue
      }
    }
  }

  let stat: fs.Stats
  try {
    stat = fs.statSync(scenePkgPath)
  } catch {
    return null
  }
  if (!stat.isFile() || stat.size < 16 || stat.size > MAX_PKG_BYTES) return null

  let fd: number | null = null
  try {
    fd = fs.openSync(scenePkgPath, "r")
    const index = parsePkgIndexFromFd(fd, stat.size)
    if (!index) return null

    const preferredStem = findPreferredBackgroundTextureFromFd(fd, index)
    const candidates = index.entries.filter((e) => {
      const lower = e.name.toLowerCase()
      if (!lower.startsWith("materials/") || !lower.endsWith(".tex")) return false
      if (SKIP_TEX_RE.test(lower)) return false
      return true
    })

    let bestEntry: PkgEntry | null = null
    let bestHdr: TexHeader | null = null
    let bestScore = -1

    // Read only the first 256 bytes of each candidate .tex header (avoids loading 100MB+ archives into RAM!)
    for (const entry of candidates) {
      const probeLen = Math.min(entry.length, 256)
      const head = readFileRange(fd, index.dataStart + entry.offset, probeLen)
      if (!head) continue
      const hdr = parseTexHeader(head, entry.length)
      if (!hdr || hdr.isVideoMp4) continue
      const hasEmbedded = detectEmbeddedImage(hdr.payload) !== null
      const isSupportedRaw = hdr.format === 0 || hdr.format === 4 || hdr.format === 6 || hdr.format === 7
      if (!hasEmbedded && !isSupportedRaw) continue

      const score = scoreCandidateEntry(entry, hdr, preferredStem)
      if (score > bestScore) {
        bestScore = score
        bestEntry = entry
        bestHdr = hdr
      }
    }

    if (!bestEntry || !bestHdr) return null

    // Read ONLY the single winning mip-0 payload from disk
    const payload = readFileRange(fd, index.dataStart + bestEntry.offset + bestHdr.payloadOffset, bestHdr.mipBytes)
    if (!payload || payload.length !== bestHdr.mipBytes) return null

    // Path A: embedded full-resolution JPEG / PNG / WebP (instant, lossless extraction)
    const embedded = detectEmbeddedImage(payload)
    if (embedded) {
      const outPath = path.join(outDir, `${cacheKey}${embedded.ext}`)
      fs.writeFileSync(outPath, payload)
      return {
        path: outPath,
        mime: embedded.mime,
        width: bestHdr.imgWidth,
        height: bestHdr.imgHeight,
        sourceEntry: bestEntry.name,
        sizeBytes: payload.length,
      }
    }

    // Path B: raw / LZ4-compressed RGBA8888 or BC1/BC2/BC3 (DXT1/3/5) -> crop -> crisp JPEG
    if (bestHdr.format === 0 || bestHdr.format === 4 || bestHdr.format === 6 || bestHdr.format === 7) {
      let rawBytes: Buffer | null
      if (bestHdr.isLz4) {
        const fallbackSz = bestHdr.format === 0
          ? bestHdr.texWidth * bestHdr.texHeight * 4
          : Math.ceil(bestHdr.texWidth / 4) * Math.ceil(bestHdr.texHeight / 4) * (bestHdr.format === 7 ? 8 : 16)
        rawBytes = decompressLz4Block(payload, bestHdr.decompSize || fallbackSz)
      } else {
        rawBytes = payload
      }
      if (!rawBytes) return null

      const rgba = bestHdr.format === 0
        ? rawBytes
        : decodeDxtToRgba(rawBytes, bestHdr.texWidth, bestHdr.texHeight, bestHdr.format)
      if (!rgba || rgba.length < bestHdr.texWidth * bestHdr.texHeight * 4) return null

      const outPath = path.join(outDir, `${cacheKey}.jpg`)
      if (encodeRawRgbaToJpeg(rgba, bestHdr.texWidth, bestHdr.texHeight, bestHdr.imgWidth, bestHdr.imgHeight, outPath, maxWidth)) {
        const dims = readImageDimensions(outPath)
        return {
          path: outPath,
          mime: "image/jpeg",
          width: dims?.width ?? bestHdr.imgWidth,
          height: dims?.height ?? bestHdr.imgHeight,
          sourceEntry: bestEntry.name,
          sizeBytes: fs.statSync(outPath).size,
        }
      }
    }

    return null
  } catch {
    return null
  } finally {
    if (fd !== null) {
      try { fs.closeSync(fd) } catch { /* ignore */ }
    }
  }
}
