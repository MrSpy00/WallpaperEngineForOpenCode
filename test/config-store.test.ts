import { afterEach, describe, expect, test } from "bun:test"
import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import {
  buildStorePaths,
  loadConfig,
  loadCustomPresets,
  pruneDiskCache,
  saveConfig,
  saveCustomPresets,
} from "../src/core/config-store.js"
import { createDefaultConfig } from "../src/core/schema.js"

const tempDirs: string[] = []

function makeTempDir(): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "aegis-wp-cfg-"))
  tempDirs.push(dir)
  return dir
}

afterEach(() => {
  for (const dir of tempDirs.splice(0)) {
    fs.rmSync(dir, { recursive: true, force: true })
  }
})

describe("config-store", () => {
  test("saves JSON atomically without UTF-8 BOM", () => {
    const paths = buildStorePaths(makeTempDir())
    const cfg = createDefaultConfig()
    cfg.appearance.opacity = 0.62
    saveConfig(cfg, paths)

    const bytes = fs.readFileSync(paths.configFile)
    expect(bytes[0] === 0xef && bytes[1] === 0xbb && bytes[2] === 0xbf).toBe(false)
    const loaded = loadConfig(paths)
    expect(loaded.config.appearance.opacity).toBe(0.62)
    expect(loaded.recoveredFromCorrupt).toBeUndefined()
  })

  test("backs up corrupt config.json and recovers with defaults", () => {
    const paths = buildStorePaths(makeTempDir())
    fs.mkdirSync(paths.dataDir, { recursive: true })
    fs.writeFileSync(paths.configFile, "{corrupt json!!!", "utf8")

    const res = loadConfig(paths)
    expect(res.config.enabled).toBe(true)
    expect(res.recoveredFromCorrupt).toBeDefined()
    expect(fs.existsSync(res.recoveredFromCorrupt!)).toBe(true)
  })

  test("persists custom presets and skips built-in entries", () => {
    const paths = buildStorePaths(makeTempDir())
    saveCustomPresets(
      [
        { id: "b1", name: "BuiltIn", description: "", builtIn: true, appearance: {} },
        { id: "c1", name: "Custom One", description: "Mine", builtIn: false, appearance: { opacity: 0.5 } },
      ],
      paths,
    )
    const loaded = loadCustomPresets(paths)
    expect(loaded.length).toBe(1)
    expect(loaded[0].id).toBe("c1")
    expect(loaded[0].appearance.opacity).toBe(0.5)
  })

  test("pruneDiskCache removes stale v1 scene extracts and enforces LRU byte/file caps", () => {
    const dir = makeTempDir()
    const thumbs = path.join(dir, "thumbs")
    fs.mkdirSync(thumbs, { recursive: true })
    const now = Date.now() / 1000
    // Stale v1 scene extract (must always be removed)
    fs.writeFileSync(path.join(thumbs, "scene-a1b2c3d4.png"), Buffer.alloc(1024))
    // 3 valid v2 files with ordered mtimes
    const f1 = path.join(thumbs, "scene-v2-11111111.jpg")
    const f2 = path.join(thumbs, "scene-v2-22222222.jpg")
    const f3 = path.join(thumbs, "thumb-33333333.jpg")
    fs.writeFileSync(f1, Buffer.alloc(2000))
    fs.writeFileSync(f2, Buffer.alloc(2000))
    fs.writeFileSync(f3, Buffer.alloc(1000))
    fs.utimesSync(f1, now - 300, now - 300) // oldest
    fs.utimesSync(f2, now - 100, now - 100)
    fs.utimesSync(f3, now - 10, now - 10) // newest

    const res = pruneDiskCache(thumbs, { maxBytes: 3500, maxFiles: 10 })
    expect(res.removedFiles).toBe(2) // stale v1 + oldest f1
    expect(fs.existsSync(f1)).toBe(false)
    expect(fs.existsSync(f2)).toBe(true)
    expect(fs.existsSync(f3)).toBe(true)
    expect(res.remainingBytes).toBe(3000)
  })
})
