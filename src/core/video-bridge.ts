import { spawn, spawnSync, type ChildProcessByStdio } from "node:child_process"
import type { Readable } from "node:stream"

export interface VideoFrameSnapshot {
  seq: number
  base64: string
  width: number
  height: number
  fps: number
  updatedAt: number
}

export interface VideoBridgeStatus {
  running: boolean
  activeItemId: string | null
  ffmpegAvailable: boolean
  seq: number
  error: string | null
}

let cachedFfmpegPath: string | null | undefined

export function detectFfmpegPath(): string | null {
  if (cachedFfmpegPath !== undefined) return cachedFfmpegPath
  const cmd = process.platform === "win32" ? "where" : "which"
  try {
    const res = spawnSync(cmd, ["ffmpeg"], { encoding: "utf8", timeout: 3000 })
    if (res.status === 0 && typeof res.stdout === "string") {
      const firstLine = res.stdout.split(/\r?\n/).map((l) => l.trim()).find((l) => l.length > 0)
      if (firstLine) {
        cachedFfmpegPath = firstLine
        return firstLine
      }
    }
  } catch {
    // ignore
  }
  cachedFfmpegPath = null
  return null
}

export function buildFfmpegFrameArgs(
  inputPath: string,
  fps: number,
  maxWidth: number,
): string[] {
  const safeFps = Math.max(5, Math.min(60, Math.round(fps)))
  const safeDim = Math.max(320, Math.min(1920, Math.round(maxWidth)))
  // Bound longest side cleanly for landscape, portrait, and square videos with even pixel sizes.
  const vf = `fps=${safeFps},scale='if(gte(iw,ih),min(${safeDim},iw),-2)':'if(gte(iw,ih),-2,min(${safeDim},ih))',scale=trunc(iw/2)*2:trunc(ih/2)*2`
  return [
    "-hide_banner",
    "-loglevel",
    "error",
    "-threads",
    "4",
    "-stream_loop",
    "-1",
    "-re",
    "-i",
    inputPath,
    "-an",
    "-sn",
    "-dn",
    "-vf",
    vf,
    "-pix_fmt",
    "yuvj420p",
    "-q:v",
    "7",
    "-f",
    "image2pipe",
    "-vcodec",
    "mjpeg",
    "pipe:1",
  ]
}

function readJpegDimensions(buf: Buffer): { width: number; height: number } | null {
  let i = 2
  const len = Math.min(buf.length, 65536)
  while (i + 9 < len) {
    if (buf[i] !== 0xff) { i += 1; continue }
    const marker = buf[i + 1]
    if (marker === 0xd8 || marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) { i += 2; continue }
    if (marker === 0xd9 || marker === 0xda) break
    const segLen = buf.readUInt16BE(i + 2)
    if (segLen < 2) break
    if (marker === 0xc0 || marker === 0xc1 || marker === 0xc2) {
      return { width: buf.readUInt16BE(i + 7), height: buf.readUInt16BE(i + 5) }
    }
    i += 2 + segLen
  }
  return null
}

const JPEG_SOI = Buffer.from([0xff, 0xd8])
const JPEG_EOI = Buffer.from([0xff, 0xd9])
const MAX_BUFFER_BYTES = 4 * 1024 * 1024
const STALL_TIMEOUT_MS = 20_000

/**
 * Single-slot bounded MJPEG frame bridge using ffmpeg.
 * Always keeps only the latest frame in memory to prevent RAM growth.
 */
export class VideoBridge {
  private proc: ChildProcessByStdio<null, Readable, Readable> | null = null
  private activeItemId: string | null = null
  private activePath: string | null = null
  private fps = 24
  private width = 1280
  private seq = 0
  private latestFrame: VideoFrameSnapshot | null = null
  private lastChunkAt = 0
  private lastError: string | null = null
  private chunkBuf: Buffer = Buffer.alloc(0)
  private watchdog: NodeJS.Timeout | null = null

  public isAvailable(): boolean {
    return detectFfmpegPath() !== null
  }

  public getStatus(): VideoBridgeStatus {
    return {
      running: this.proc !== null,
      activeItemId: this.activeItemId,
      ffmpegAvailable: this.isAvailable(),
      seq: this.seq,
      error: this.lastError,
    }
  }

  public getLatestFrame(): VideoFrameSnapshot | null {
    return this.latestFrame
  }

  public start(itemId: string, filePath: string, fps: number, maxWidth: number): boolean {
    const ffmpeg = detectFfmpegPath()
    if (!ffmpeg) {
      this.lastError = "ffmpeg not found on PATH."
      return false
    }
    if (
      this.proc &&
      this.activeItemId === itemId &&
      this.activePath === filePath &&
      this.fps === fps &&
      this.width === maxWidth
    ) {
      return true
    }

    this.stop()
    this.activeItemId = itemId
    this.activePath = filePath
    this.fps = fps
    this.width = maxWidth
    this.lastError = null
    this.chunkBuf = Buffer.alloc(0)
    this.lastChunkAt = Date.now()

    const args = buildFfmpegFrameArgs(filePath, fps, maxWidth)
    try {
      const proc = spawn(ffmpeg, args, {
        stdio: ["ignore", "pipe", "pipe"],
        windowsHide: true,
      })
      this.proc = proc

      proc.stdout.on("data", (chunk: Buffer) => {
        this.lastChunkAt = Date.now()
        this.ingestChunk(chunk)
      })

      proc.stderr.on("data", (chunk: Buffer) => {
        const msg = chunk.toString("utf8").trim()
        if (msg) this.lastError = msg.slice(0, 240)
      })

      proc.on("error", (err) => {
        this.lastError = err.message
        this.cleanupProcess()
      })

      proc.on("close", () => {
        if (this.proc === proc) {
          this.cleanupProcess()
        }
      })

      this.watchdog = setInterval(() => {
        if (Date.now() - this.lastChunkAt > STALL_TIMEOUT_MS) {
          this.lastError = "Video decoder stalled; stopped."
          this.stop()
        }
      }, 5000)
      if (this.watchdog.unref) this.watchdog.unref()

      return true
    } catch (err) {
      this.lastError = err instanceof Error ? err.message : String(err)
      this.cleanupProcess()
      return false
    }
  }

  private ingestChunk(chunk: Buffer): void {
    if (this.chunkBuf.length + chunk.length > MAX_BUFFER_BYTES) {
      // Drop stale buffer under extreme backpressure to bound RAM
      this.chunkBuf = Buffer.alloc(0)
      return
    }
    this.chunkBuf = this.chunkBuf.length === 0 ? chunk : Buffer.concat([this.chunkBuf, chunk])

    // Extract newest complete JPEG frame inside the buffer
    let lastComplete: Buffer | null = null
    let searchFrom = 0
    while (searchFrom < this.chunkBuf.length) {
      const start = this.chunkBuf.indexOf(JPEG_SOI, searchFrom)
      if (start === -1) {
        this.chunkBuf = Buffer.alloc(0)
        break
      }
      const end = this.chunkBuf.indexOf(JPEG_EOI, start + 2)
      if (end === -1) {
        this.chunkBuf = this.chunkBuf.subarray(start)
        break
      }
      lastComplete = this.chunkBuf.subarray(start, end + 2)
      searchFrom = end + 2
      if (searchFrom >= this.chunkBuf.length) {
        this.chunkBuf = Buffer.alloc(0)
      }
    }

    if (lastComplete) {
      const dims = readJpegDimensions(lastComplete)
      this.seq += 1
      this.latestFrame = {
        seq: this.seq,
        base64: lastComplete.toString("base64"),
        width: dims?.width ?? this.width,
        height: dims?.height ?? Math.round((this.width * 9) / 16),
        fps: this.fps,
        updatedAt: Date.now(),
      }
    }
  }

  private cleanupProcess(): void {
    if (this.watchdog) {
      clearInterval(this.watchdog)
      this.watchdog = null
    }
    this.proc = null
  }

  public stop(): void {
    const proc = this.proc
    this.cleanupProcess()
    this.activeItemId = null
    this.activePath = null
    this.latestFrame = null
    this.chunkBuf = Buffer.alloc(0)
    if (proc) {
      try {
        proc.kill("SIGKILL")
      } catch {
        // already exited
      }
    }
  }
}
