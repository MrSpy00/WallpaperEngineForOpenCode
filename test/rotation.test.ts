import { describe, expect, test } from "bun:test"
import { pickNextWallpaper } from "../src/core/rotation.js"
import type { WallpaperItem } from "../src/core/schema.js"

const ITEMS: WallpaperItem[] = [
  { id: "a", title: "A", kind: "shader", source: "builtin", tags: [], addedAt: 0 },
  { id: "b", title: "B", kind: "image", source: "local", tags: [], addedAt: 0 },
  { id: "c", title: "C", kind: "video", source: "local", tags: [], addedAt: 0 },
]

describe("rotation", () => {
  test("sequential wraps around and excludes hidden items", () => {
    expect(pickNextWallpaper(ITEMS, "a", { order: "sequential" })?.id).toBe("b")
    expect(pickNextWallpaper(ITEMS, "c", { order: "sequential" })?.id).toBe("a")
    expect(pickNextWallpaper(ITEMS, "a", { order: "sequential", hiddenIds: ["b"] })?.id).toBe("c")
  })

  test("shuffle never picks the current item when alternatives exist", () => {
    const picked = pickNextWallpaper(ITEMS, "b", { order: "shuffle", randomFn: () => 0.99 })
    expect(picked?.id).not.toBe("b")
  })

  test("returns null when no eligible items remain", () => {
    expect(pickNextWallpaper(ITEMS, "a", { order: "sequential", hiddenIds: ["a", "b", "c"] })).toBeNull()
  })
})
