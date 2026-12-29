import { describe, expect, test } from "bun:test"
import {
  BUILT_IN_PRESETS,
  BUILT_IN_SHADERS,
  CONFIG_SCHEMA_VERSION,
  createDefaultConfig,
  mergeConfigPatch,
  normalizeConfig,
  parseImportedPreset,
  sanitizePresetForExport,
} from "../src/core/schema.js"

describe("schema", () => {
  test("creates valid defaults with 7 shaders and 8 presets", () => {
    const cfg = createDefaultConfig()
    expect(cfg.schemaVersion).toBe(CONFIG_SCHEMA_VERSION)
    expect(cfg.enabled).toBe(true)
    expect(cfg.activeId).toBe("shader:aurora")
    expect(BUILT_IN_SHADERS.length).toBe(7)
    expect(BUILT_IN_PRESETS.length).toBe(8)
    expect(cfg.appearance.anchor).toBe("center")
    expect(cfg.appearance.maskShape).toBe("none")
    expect(cfg.appearance.rotationDeg).toBe(0)
    expect(cfg.appearance.gamma).toBe(1.0)
    expect(cfg.ui.titlebarPillStyle).toBe("compact")
  })

  test("clamps out-of-range numeric values and rejects invalid enums", () => {
    const cfg = normalizeConfig({
      activeKind: "invalid-kind",
      shaderPreset: "nonexistent",
      appearance: {
        opacity: 99,
        sidebarOpacity: -5,
        blur: 500,
        brightness: 0.01,
        contrast: 50,
        scrimColor: "not-a-color",
        tintColor: "#112233",
        region: "outer-space",
        crossfadeMs: 99999,
      },
      performance: {
        videoFps: 144,
        maxImageDimension: 9999,
      },
      rotation: {
        intervalMinutes: 0,
        includeTypes: [],
      },
    })
    expect(cfg.activeKind).toBe("shader")
    expect(cfg.shaderPreset).toBe("aurora")
    expect(cfg.appearance.opacity).toBe(1)
    expect(cfg.appearance.sidebarOpacity).toBe(0)
    expect(cfg.appearance.blur).toBe(24)
    expect(cfg.appearance.brightness).toBe(0.2)
    expect(cfg.appearance.contrast).toBe(2.0)
    expect(cfg.appearance.scrimColor).toBe("auto")
    expect(cfg.appearance.tintColor).toBe("#112233")
    expect(cfg.appearance.region).toBe("window")
    expect(cfg.appearance.crossfadeMs).toBe(2000)
    expect(cfg.performance.videoFps).toBe(24)
    expect(cfg.performance.maxImageDimension).toBe(2560)
    expect(cfg.rotation.intervalMinutes).toBe(1)
    expect(cfg.rotation.includeTypes.length).toBeGreaterThan(0)
  })

  test("mergeConfigPatch preserves untouched nested fields", () => {
    const cfg = createDefaultConfig()
    const next = mergeConfigPatch(cfg, { appearance: { opacity: 0.55 } })
    expect(next.appearance.opacity).toBe(0.55)
    expect(next.appearance.blur).toBe(cfg.appearance.blur)
    expect(next.performance.videoFps).toBe(cfg.performance.videoFps)
  })

  test("sanitizePresetForExport strips local paths and round-trips safely", () => {
    const cfg = createDefaultConfig()
    cfg.library.customFolders.push("/secret/personal/wallpapers")
    cfg.appearance.opacity = 0.44
    cfg.shaderPreset = "matrix"
    const exported = sanitizePresetForExport(cfg, "My Matrix", "Test desc")
    const json = JSON.stringify(exported)
    expect(json).not.toContain("/secret/personal/wallpapers")
    expect(json).not.toContain("customFolders")
    expect(json).not.toContain("importedItems")

    const parsed = parseImportedPreset(json)
    expect(parsed.ok).toBe(true)
    if (parsed.ok) {
      expect(parsed.preset.name).toBe("My Matrix")
      expect(parsed.preset.shaderPreset).toBe("matrix")
      expect(parsed.preset.appearance.opacity).toBe(0.44)
      expect(parsed.preset.builtIn).toBe(false)
    }
  })

  test("parseImportedPreset rejects invalid JSON and wrong format", () => {
    expect(parseImportedPreset("{bad").ok).toBe(false)
    expect(parseImportedPreset(JSON.stringify({ format: "other" })).ok).toBe(false)
    expect(parseImportedPreset("").ok).toBe(false)
  })
})
