import { afterEach, describe, expect, test } from "bun:test"
import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import { buildStorePaths } from "../src/core/config-store.js"
import { WallpaperEngineService } from "../src/core/service.js"

const tempDirs: string[] = []

function makeTempDir(): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "wefo-srv-"))
  tempDirs.push(dir)
  return dir
}

afterEach(() => {
  for (const dir of tempDirs.splice(0)) {
    fs.rmSync(dir, { recursive: true, force: true })
  }
})

describe("WallpaperEngineService", () => {
  test("manages state, shader switching, presets, and exports without local paths", () => {
    const dir = makeTempDir()
    const paths = buildStorePaths(dir)
    const service = new WallpaperEngineService({ paths, steamRootsOverride: [] })

    const init = service.getState()
    expect(init.builtInShaders.length).toBe(7)
    expect(init.presets.length).toBe(8)

    const switched = service.selectWallpaper("shader:matrix")
    expect(switched.ok).toBe(true)
    expect(switched.config.shaderPreset).toBe("matrix")

    const saved = service.savePreset("Lab Matrix", "Testing")
    expect(saved.ok).toBe(true)
    const applied = service.applyPreset("nordic-aurora")
    expect(applied.ok).toBe(true)
    expect(applied.config?.shaderPreset).toBe("aurora")

    const exported = service.exportPreset("Clean")
    expect(exported.ok).toBe(true)
    expect(exported.json).not.toContain(dir)

    const imported = service.importPreset(exported.json)
    expect(imported.ok).toBe(true)

    const deleted = service.deletePreset(saved.preset!.id)
    expect(deleted.ok).toBe(true)

    expect(service.formatStatusSummary()).toContain("Wallpaper Engine For OpenCode")
    expect(init.capabilities.version).toBe(
      (JSON.parse(fs.readFileSync(path.join(import.meta.dir, "..", "package.json"), "utf8")) as { version: string }).version,
    )
    service.dispose()
  })

  test("imports local image safely, blocks arbitrary asset reads, and cleans up on remove", () => {
    const dir = makeTempDir()
    const paths = buildStorePaths(path.join(dir, "store"))
    const sample = path.join(dir, "sample.png")
    const pngBytes = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10, 0, 0, 0, 0])
    fs.writeFileSync(sample, pngBytes)

    const service = new WallpaperEngineService({ paths, steamRootsOverride: [] })
    const badRead = service.readAssetBase64("nonexistent")
    expect(badRead.ok).toBe(false)

    const imp = service.importLocalFile(sample, "Sample")
    expect(imp.ok).toBe(true)
    const itemId = imp.item!.id

    const read = service.readAssetBase64(itemId)
    expect(read.ok).toBe(true)
    expect(read.mime).toBe("image/png")
    expect(Buffer.from(read.base64!, "base64").equals(pngBytes)).toBe(true)

    const removed = service.removeImported(itemId)
    expect(removed.ok).toBe(true)
    expect(service.readAssetBase64(itemId).ok).toBe(false)
    service.dispose()
  })

  test("readAssetBase64 supports thumb flag and maxWidth without undefined outputs", () => {
    const dir = makeTempDir()
    const paths = buildStorePaths(path.join(dir, "store"))
    const sample = path.join(dir, "tiny.png")
    const pngBytes = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10, 0, 0, 0, 0])
    fs.writeFileSync(sample, pngBytes)

    const service = new WallpaperEngineService({ paths, steamRootsOverride: [] })
    const imp = service.importLocalFile(sample, "Tiny")
    expect(imp.ok).toBe(true)
    const res = service.readAssetBase64(imp.item!.id, true, { thumb: true, maxWidth: 160 })
    expect(res.ok).toBe(true)
    expect(res.thumb).toBe(true)
    expect(typeof res.base64).toBe("string")
    expect((res.base64 as string).length).toBeGreaterThan(0)
    service.dispose()
  })

  test("never emits explicit undefined properties in scanned items or RPC outputs", () => {
    const dir = makeTempDir()
    const paths = buildStorePaths(path.join(dir, "store"))
    const ws = path.join(dir, "steamapps", "workshop", "content", "431960", "2001")
    fs.mkdirSync(ws, { recursive: true })
    fs.writeFileSync(path.join(ws, "preview.jpg"), "fake")
    fs.writeFileSync(path.join(ws, "project.json"), JSON.stringify({ title: "Minimal", type: "scene", preview: "preview.jpg" }))

    const service = new WallpaperEngineService({ paths, steamRootsOverride: [dir] })
    const assertNoUndefined = (val: unknown, trail = "$"): void => {
      if (val === undefined) throw new Error(`Found undefined at ${trail}`)
      if (Array.isArray(val)) {
        val.forEach((v, idx) => assertNoUndefined(v, `${trail}[${idx}]`))
        return
      }
      if (val && typeof val === "object") {
        for (const [k, v] of Object.entries(val as Record<string, unknown>)) {
          assertNoUndefined(v, `${trail}.${k}`)
        }
      }
    }

    assertNoUndefined(service.scanLibrary(), "scanLibrary")
    assertNoUndefined(service.listWallpapers(), "listWallpapers")
    service.dispose()
  })
})
