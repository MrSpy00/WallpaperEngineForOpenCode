import { afterEach, describe, expect, test } from "bun:test"
import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import { decompressLz4Block, decodeDxtToRgba, extractSceneBackground, parseScenePkg, readImageDimensions } from "../src/core/scene-pkg.js"

const tempDirs: string[] = []
function makeTempDir(): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "aegis-pkg-"))
  tempDirs.push(dir)
  return dir
}

afterEach(() => {
  for (const d of tempDirs.splice(0)) {
    fs.rmSync(d, { recursive: true, force: true })
  }
})

function buildMockPkg(entries: Array<{ name: string; data: Buffer }>): Buffer {
  const ver = Buffer.from("PKGV0023", "ascii")
  const parts: Buffer[] = []
  const hdr = Buffer.alloc(4)
  hdr.writeUInt32LE(ver.length, 0)
  parts.push(hdr, ver)
  const cnt = Buffer.alloc(4)
  cnt.writeUInt32LE(entries.length, 0)
  parts.push(cnt)

  let off = 0
  for (const e of entries) {
    const nb = Buffer.from(e.name, "utf8")
    const nl = Buffer.alloc(4); nl.writeUInt32LE(nb.length, 0)
    const meta = Buffer.alloc(8); meta.writeUInt32LE(off, 0); meta.writeUInt32LE(e.data.length, 4)
    parts.push(nl, nb, meta)
    off += e.data.length
  }
  for (const e of entries) parts.push(e.data)
  return Buffer.concat(parts)
}

function buildMockTexEmbedded(width: number, height: number, imgBytes: Buffer, texb = "TEXB0004"): Buffer {
  const texv = Buffer.from("TEXV0005\0", "ascii")
  const texi = Buffer.from("TEXI0001\0", "ascii")
  const info = Buffer.alloc(28)
  info.writeInt32LE(0, 0) // format RGBA8888
  info.writeInt32LE(2, 4) // flags
  info.writeInt32LE(width, 8)
  info.writeInt32LE(height, 12)
  info.writeInt32LE(width, 16)
  info.writeInt32LE(height, 20)
  info.writeInt32LE(0, 24)
  const bTag = Buffer.from(`${texb}\0`, "ascii")
  const extraSize = texb === "TEXB0004" ? 32 : 28
  const mipHdr = Buffer.alloc(extraSize)
  let p = 0
  mipHdr.writeInt32LE(1, p); p += 4 // imgCount
  mipHdr.writeInt32LE(2, p); p += 4 // freeImage JPEG
  if (texb === "TEXB0004") { mipHdr.writeInt32LE(0, p); p += 4 } // isVideoMp4
  mipHdr.writeInt32LE(1, p); p += 4 // mipCount
  mipHdr.writeInt32LE(width, p); p += 4
  mipHdr.writeInt32LE(height, p); p += 4
  mipHdr.writeInt32LE(0, p); p += 4 // isLz4
  mipHdr.writeInt32LE(0, p); p += 4 // decompSz
  // Append mipBytes before payload
  const sz = Buffer.alloc(4); sz.writeInt32LE(imgBytes.length, 0)
  return Buffer.concat([texv, texi, info, bTag, mipHdr, sz, imgBytes])
}

describe("scene-pkg extractor", () => {
  test("decompressLz4Block decodes literals and back-reference matches safely", () => {
    // 4 literals "ABCD" (token 0x40), offset 4 (0x04,0x00), match len 4+0=4 -> "ABCDABCD"
    const compressed = Buffer.from([0x40, 0x41, 0x42, 0x43, 0x44, 0x04, 0x00])
    const out = decompressLz4Block(compressed, 8)
    expect(out?.toString("ascii")).toBe("ABCDABCD")
    // Reject mismatched/corrupt sizes
    expect(decompressLz4Block(compressed, 100)).toBeNull()
    expect(decompressLz4Block(Buffer.from([0x40, 0x41]), 4)).toBeNull()
  })

  test("parses PKGV0023 and prefers background texture over foreground cutout", () => {
    const dir = makeTempDir()
    const bgJpg = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(2048, 0x11)])
    const fgPng = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(4096, 0x22)])
    const pkgBuf = buildMockPkg([
      { name: "materials/hero.tex", data: buildMockTexEmbedded(1920, 1080, fgPng, "TEXB0004") },
      { name: "materials/hero background.tex", data: buildMockTexEmbedded(3840, 2160, bgJpg, "TEXB0004") },
      { name: "materials/masks/hero_mask.tex", data: buildMockTexEmbedded(3840, 2160, bgJpg, "TEXB0004") },
    ])
    const pkgPath = path.join(dir, "scene.pkg")
    fs.writeFileSync(pkgPath, pkgBuf)

    const parsed = parseScenePkg(pkgPath)
    expect(parsed?.version).toBe("PKGV0023")
    expect(parsed?.entries.length).toBe(3)

    const extracted = extractSceneBackground(pkgPath, path.join(dir, "out"), "test-scene", 2560)
    expect(extracted).not.toBeNull()
    expect(extracted!.sourceEntry).toBe("materials/hero background.tex")
    expect(extracted!.mime).toBe("image/jpeg")
    expect(extracted!.width).toBe(3840)
    expect(extracted!.height).toBe(2160)
    expect(fs.readFileSync(extracted!.path).equals(bgJpg)).toBe(true)

    // Second call hits disk cache immediately
    const cached = extractSceneBackground(pkgPath, path.join(dir, "out"), "test-scene", 2560)
    expect(cached?.sourceEntry).toBe("cache")
  })

  test("decodeDxtToRgba decodes BC1 (DXT1) and BC3 (DXT5) blocks cleanly", () => {
    // 4x4 DXT1 block: c0=0xF800 (red), c1=0x001F (blue), all indices 0 (red)
    const dxt1 = Buffer.alloc(8)
    dxt1.writeUInt16LE(0xf800, 0)
    dxt1.writeUInt16LE(0x001f, 2)
    dxt1.writeUInt32LE(0x00000000, 4)
    const rgba1 = decodeDxtToRgba(dxt1, 4, 4, 7)
    expect(rgba1).not.toBeNull()
    expect(rgba1![0]).toBe(255)
    expect(rgba1![1]).toBe(0)
    expect(rgba1![2]).toBe(0)
    expect(rgba1![3]).toBe(255)

    // 4x4 DXT5 block: a0=200, a1=100, alpha idx=0, color idx=1 (blue)
    const dxt5 = Buffer.alloc(16)
    dxt5[0] = 200
    dxt5[1] = 100
    dxt5.writeUInt16LE(0xf800, 8)
    dxt5.writeUInt16LE(0x001f, 10)
    dxt5.writeUInt32LE(0x55555555, 12) // all 1s
    const rgba5 = decodeDxtToRgba(dxt5, 4, 4, 4)
    expect(rgba5).not.toBeNull()
    expect(rgba5![0]).toBe(0)
    expect(rgba5![2]).toBe(255)
    expect(rgba5![3]).toBe(200)
  })

  test("readImageDimensions parses PNG header dimensions accurately", () => {
    const dir = makeTempDir()
    const p = path.join(dir, "dim.png")
    const png = Buffer.alloc(24)
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]).copy(png, 0)
    png.writeUInt32BE(2560, 16)
    png.writeUInt32BE(1440, 20)
    fs.writeFileSync(p, png)
    expect(readImageDimensions(p)).toEqual({ width: 2560, height: 1440 })
  })
})
