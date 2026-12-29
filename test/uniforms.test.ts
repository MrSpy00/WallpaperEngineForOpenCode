import { describe, expect, test } from "bun:test"
import { createRequire } from "node:module"
import { createDefaultConfig } from "../src/core/schema.js"
import { needsClock, packWallpaperUniforms, parseHexRgb, UNIFORM_SLOT_COUNT } from "../src/core/uniforms.js"

const requireCjs = createRequire(import.meta.url)
const guiConstants = requireCjs("../gui/constants.js") as {
  defaultConfig: () => unknown
  packUniforms: (cfg: unknown, rt: Record<string, unknown>) => number[]
}

describe("uniforms", () => {
  test("parseHexRgb parses 6- and 8-digit hex colors with fallback", () => {
    const rgb = parseHexRgb("#ff8000", { r: 0, g: 0, b: 0 })
    expect(rgb.r).toBeCloseTo(1, 3)
    expect(rgb.g).toBeCloseTo(128 / 255, 3)
    expect(rgb.b).toBeCloseTo(0, 3)

    const fallback = parseHexRgb("invalid", { r: 0.2, g: 0.3, b: 0.4 })
    expect(fallback).toEqual({ r: 0.2, g: 0.3, b: 0.4 })
  })

  test("packs 64 finite floats and applies settingsYield on settings route", () => {
    const cfg = createDefaultConfig()
    cfg.appearance.opacity = 0.6
    cfg.appearance.settingsYield = true
    cfg.appearance.settingsYieldFactor = 0.3

    const normal = packWallpaperUniforms(cfg, { isSettingsRoute: false, themeBg: "#101014" })
    const yielded = packWallpaperUniforms(cfg, { isSettingsRoute: true, themeBg: "#101014" })

    expect(normal.length).toBe(UNIFORM_SLOT_COUNT)
    expect(normal.every((n) => Number.isFinite(n))).toBe(true)
    expect(normal[3]).toBeCloseTo(0.6, 5)
    expect(normal[35]).toBe(0)
    expect(yielded[3]).toBeCloseTo(0.18, 5)
    expect(yielded[35]).toBe(1)
  })

  test("needsClock turns off when disabled, paused, blurred, or static image settled", () => {
    const cfg = createDefaultConfig()
    expect(needsClock(cfg, { isFocused: true, isVisible: true })).toBe(true)
    expect(needsClock(cfg, { isFocused: false, isVisible: true })).toBe(false)
    expect(needsClock(cfg, { isFocused: true, isVisible: false })).toBe(false)
    expect(needsClock(cfg, { reducedMotion: true })).toBe(false)

    cfg.activeKind = "image"
    expect(needsClock(cfg, { isFocused: true, isVisible: true, hasCrossfadeTex: false })).toBe(false)
    expect(needsClock(cfg, { isFocused: true, isVisible: true, hasCrossfadeTex: true, crossfadeProgress: 0.4 })).toBe(true)
  })

  test("packs geometry, shape, grading, and shader slots 39..59 in exact TS/CJS parity", () => {
    const cfg = createDefaultConfig()
    cfg.appearance.fit = "center"
    cfg.appearance.anchor = "top-right"
    cfg.appearance.zoom = 1.75
    cfg.appearance.aspectScaleX = 1.2
    cfg.appearance.aspectScaleY = 0.85
    cfg.appearance.rotationDeg = 90
    cfg.appearance.flipX = true
    cfg.appearance.flipY = false
    cfg.appearance.maskShape = "squircle"
    cfg.appearance.maskRadius = 0.16
    cfg.appearance.maskSoftness = 0.05
    cfg.appearance.maskInset = 0.04
    cfg.appearance.frameBorderGlow = 0.65
    cfg.appearance.vignetteRadius = 0.52
    cfg.appearance.vignetteSoftness = 0.48
    cfg.appearance.temperature = 0.35
    cfg.appearance.gamma = 1.25
    cfg.appearance.chromaticAberration = 0.3
    cfg.appearance.shaderComplexity = 1.5
    cfg.appearance.shaderColorMode = "custom"
    cfg.appearance.shaderPrimaryColor = "#10b981"
    cfg.appearance.shaderSecondaryColor = "#f472b6"
    cfg.appearance.glassSpecular = 0.22

    const tsArr = packWallpaperUniforms(cfg, {
      isSettingsRoute: false,
      themeBg: "#0f0f14",
      themeAccent: "#7c3aed",
      themeIsDark: true,
    })
    const jsArr = guiConstants.packUniforms(cfg, {
      isSettingsRoute: false,
      themeBg: "#0f0f14",
      themeAccent: "#7c3aed",
      isDark: true,
      crossfade: 1,
      hasCrossfadeTex: false,
      focused: true,
      visible: true,
      reducedMotion: false,
      texAspect: 16 / 9,
    })

    expect(tsArr.length).toBe(64)
    expect(jsArr.length).toBe(64)
    for (let i = 0; i < 64; i += 1) {
      expect(jsArr[i]).toBeCloseTo(tsArr[i], 6)
    }
    expect(tsArr[15]).toBe(4) // center
    expect(tsArr[39]).toBeCloseTo(Math.PI / 2, 5)
    expect(tsArr[40]).toBe(1) // flipX
    expect(tsArr[41]).toBe(0) // flipY
    expect(tsArr[42]).toBeCloseTo(1.2, 5)
    expect(tsArr[43]).toBeCloseTo(0.85, 5)
    expect(tsArr[44]).toBe(2) // squircle
    expect(tsArr[51]).toBeCloseTo(0.35, 5)
    expect(tsArr[52]).toBeCloseTo(1.25, 5)
    expect(tsArr[53]).toBeCloseTo(0.3, 5)
    expect(tsArr[54]).toBeCloseTo(1.5, 5)
    expect(tsArr[58]).toBeCloseTo(0.22, 5)
    expect(tsArr[59]).toBe(6) // top-right
  })
})
