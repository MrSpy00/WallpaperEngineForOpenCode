import { afterEach, describe, expect, test } from "bun:test"
import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import {
  isPathWithinAllowedRoots,
  parseLibraryFoldersVdf,
  parseProjectJsonSafe,
  scanAllWallpapers,
} from "../src/core/wallpaper-scanner.js"

const tempDirs: string[] = []

function makeTempDir(): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "aegis-wp-scan-"))
  tempDirs.push(dir)
  return dir
}

afterEach(() => {
  for (const dir of tempDirs.splice(0)) {
    fs.rmSync(dir, { recursive: true, force: true })
  }
})

describe("wallpaper-scanner", () => {
  test("parses Steam libraryfolders.vdf paths and unescapes backslashes", () => {
    const vdf = `
      "libraryfolders"
      {
        "0" { "path" "C:\\\\Program Files (x86)\\\\Steam" }
        "1" { "path" "D:\\\\SteamLibrary" }
      }
    `
    const roots = parseLibraryFoldersVdf(vdf)
    expect(roots).toEqual(["C:\\Program Files (x86)\\Steam", "D:\\SteamLibrary"])
  })

  test("parseProjectJsonSafe handles BOM and trailing commas", () => {
    const meta = parseProjectJsonSafe('\uFEFF{"title": "Aurora", "type": "video",}')
    expect(meta?.title).toBe("Aurora")
    expect(meta?.type).toBe("video")
    expect(parseProjectJsonSafe("not json")).toBeNull()
  })

  test("scans mock WE 431960 video, scene preview, ignores corrupt, and scans custom folders", () => {
    const root = makeTempDir()
    const ws = path.join(root, "steamapps", "workshop", "content", "431960")

    // Valid video project
    const vidDir = path.join(ws, "1001")
    fs.mkdirSync(vidDir, { recursive: true })
    fs.writeFileSync(path.join(vidDir, "loop.mp4"), "fake-mp4")
    fs.writeFileSync(path.join(vidDir, "preview.jpg"), "fake-jpg")
    fs.writeFileSync(
      path.join(vidDir, "project.json"),
      JSON.stringify({ title: "Cyber Rain", type: "video", file: "loop.mp4", preview: "preview.jpg", tags: ["Cyberpunk"] }),
    )

    // Scene project (uses preview image)
    const sceneDir = path.join(ws, "1002")
    fs.mkdirSync(sceneDir, { recursive: true })
    fs.writeFileSync(path.join(sceneDir, "scene.pkg"), "pkg")
    fs.writeFileSync(path.join(sceneDir, "preview.gif"), "fake-gif")
    fs.writeFileSync(
      path.join(sceneDir, "project.json"),
      JSON.stringify({ title: "Neon Alley", type: "scene", file: "scene.pkg", preview: "preview.gif" }),
    )

    // Corrupt project (must be skipped cleanly)
    const badDir = path.join(ws, "1003")
    fs.mkdirSync(badDir, { recursive: true })
    fs.writeFileSync(path.join(badDir, "project.json"), "{broken")

    // Traversal attempt (must be blocked)
    const evilDir = path.join(ws, "1004")
    fs.mkdirSync(evilDir, { recursive: true })
    fs.writeFileSync(
      path.join(evilDir, "project.json"),
      JSON.stringify({ title: "Escape", type: "video", file: "../../../../etc/passwd" }),
    )

    // Custom folder
    const customDir = path.join(root, "my-walls")
    fs.mkdirSync(customDir, { recursive: true })
    fs.writeFileSync(path.join(customDir, "desk.png"), "fake-png")
    fs.writeFileSync(path.join(customDir, "ignore.txt"), "nope")

    const result = scanAllWallpapers({ steamRoots: [root], customFolders: [customDir] })
    const titles = result.items.map((i) => i.title)
    expect(titles).toContain("Cyber Rain")
    expect(titles).toContain("Neon Alley")
    expect(titles).toContain("desk")
    expect(titles).not.toContain("Escape")
    expect(result.counts.weVideo).toBe(1)
    expect(result.counts.weScenePreview).toBe(1)
    expect(result.counts.image).toBe(1)
    expect(result.counts.shader).toBe(7)
  })

  test("blocks path traversal and null bytes in isPathWithinAllowedRoots", () => {
    const base = makeTempDir()
    const inside = path.join(base, "sub", "file.png")
    const outside = path.join(path.dirname(base), "outside.png")
    expect(isPathWithinAllowedRoots(inside, [base])).toBe(true)
    expect(isPathWithinAllowedRoots(outside, [base])).toBe(false)
    expect(isPathWithinAllowedRoots(`${inside}\0.jpg`, [base])).toBe(false)
  })
})
