import { describe, expect, test } from "bun:test"
import { BUILT_IN_SHADERS } from "../src/core/schema.js"
import { renderTuiBanner } from "../src/core/tui-art.js"

describe("tui-art", () => {
  test("renders bounded banners for all 7 built-in shaders", () => {
    for (const shader of BUILT_IN_SHADERS) {
      const out = renderTuiBanner("shader", shader.id, shader.name, 60, 5)
      const lines = out.split("\n")
      expect(lines.length).toBe(7)
      expect(lines[0].startsWith("╭")).toBe(true)
      expect(lines[lines.length - 1].startsWith("╰")).toBe(true)
      expect(out).toContain(shader.name)
    }
  })

  test("clamps narrow and wide widths safely", () => {
    const narrow = renderTuiBanner("image", "aurora", "Desk", 10, 1)
    expect(narrow.split("\n")[0].length).toBe(36)
    const wide = renderTuiBanner("image", "aurora", "Desk", 500, 20)
    expect(wide.split("\n")[0].length).toBe(120)
    expect(wide.split("\n").length).toBe(11)
  })
})
