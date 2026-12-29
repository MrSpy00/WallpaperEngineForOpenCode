import {
  SHADER_INDEX_MAP,
  type AnchorMode,
  type CompositeMode,
  type FitMode,
  type MaskShape,
  type WallpaperConfig,
} from "./schema.js"

export const UNIFORM_SLOT_COUNT = 64

export interface RgbColor {
  r: number
  g: number
  b: number
}

export interface UniformRuntimeContext {
  isTextureActive?: boolean
  hasCrossfadeTex?: boolean
  crossfadeProgress?: number
  isSettingsRoute?: boolean
  isSidebarTarget?: boolean
  isFocused?: boolean
  isVisible?: boolean
  reducedMotion?: boolean
  themeBg?: string
  themeAccent?: string
  themeIsDark?: boolean
  texAspect?: number
}

const COMPOSITE_INDEX: Record<CompositeMode, number> = {
  "smart-glass": 0,
  "adaptive-readability": 1,
  "chroma-key": 2,
  "soft-blend": 3,
}

const FIT_INDEX: Record<FitMode, number> = {
  fill: 0,
  fit: 1,
  stretch: 2,
  tile: 3,
  center: 4,
}

const ANCHOR_INDEX: Record<AnchorMode, number> = {
  center: 0,
  top: 1,
  bottom: 2,
  left: 3,
  right: 4,
  "top-left": 5,
  "top-right": 6,
  "bottom-left": 7,
  "bottom-right": 8,
}

const MASK_SHAPE_INDEX: Record<MaskShape, number> = {
  none: 0,
  rounded: 1,
  squircle: 2,
  ellipse: 3,
  diamond: 4,
  band: 5,
}

export function parseHexRgb(hex: string | undefined, fallback: RgbColor): RgbColor {
  if (!hex || typeof hex !== "string") return fallback
  const match = /^#([0-9a-fA-F]{6})([0-9a-fA-F]{2})?$/.exec(hex.trim())
  if (!match) return fallback
  const intVal = Number.parseInt(match[1], 16)
  return {
    r: ((intVal >> 16) & 0xff) / 255,
    g: ((intVal >> 8) & 0xff) / 255,
    b: (intVal & 0xff) / 255,
  }
}

export function needsClock(config: WallpaperConfig, runtime: UniformRuntimeContext = {}): boolean {
  if (!config.enabled || config.paused) return false
  if (config.performance.pauseOnBlur && runtime.isFocused === false) return false
  if (config.performance.pauseOnHidden && runtime.isVisible === false) return false
  if (config.performance.respectReducedMotion && runtime.reducedMotion === true) return false

  // Crossfade transition requires a live clock until settled
  if (runtime.hasCrossfadeTex && (runtime.crossfadeProgress ?? 1) < 1) return true

  // Procedural WGSL shaders animate continuously when enabled & unpaused
  if (config.activeKind === "shader") return true

  // Video wallpaper streams frames via Images.UpdateEncodedAsync; static shader clock can stay off
  // if idleStaticClock is set, unless a shader effect like subtle grain/crt isn't time-driven
  return !config.performance.idleStaticClock
}

/**
 * Deterministic 64-float uniform buffer matching gui/shaders/wallpaper.wgsl slot-for-slot:
 *   [0]  enabled (0 | 1)
 *   [1]  mode (0..6 = procedural shaders, 7 = textured image/video)
 *   [2]  compositeMode (0=smart-glass, 1=adaptive-readability, 2=chroma-key, 3=soft-blend)
 *   [3]  effectiveOpacity (0..1)
 *   [4]  blur (0..24)
 *   [5]  textProtection (0..1)
 *   [6]  scrimOpacity (0..0.9)
 *   [7]  tintStrength (0..0.6)
 *   [8]  brightness
 *   [9]  contrast
 *   [10] saturation
 *   [11] hueShift (radians)
 *   [12] vignette
 *   [13] grain
 *   [14] crtScanlines
 *   [15] fit (0=fill, 1=fit, 2=stretch, 3=tile, 4=center)
 *   [16] zoom (0.25..4.0)
 *   [17] panX (-1.0..1.0)
 *   [18] panY (-1.0..1.0)
 *   [19] shaderSpeed (0.0..3.0)
 *   [20] shaderScale (0.25..4.0)
 *   [21] crossfade (0..1)
 *   [22] hasCrossfadeTex (0 | 1)
 *   [23] isDark (0 | 1)
 *   [24..26] themeBg RGB
 *   [27] paused / reducedMotion factor (0 = frozen time)
 *   [28..30] primary shader / themeAccent RGB
 *   [31] texAspect (width / height)
 *   [32..34] tintColor RGB
 *   [35] settingsYieldApplied (0 | 1)
 *   [36..38] scrimColor RGB
 *   [39] rotationRad (-PI..PI)
 *   [40] flipX (0 | 1)
 *   [41] flipY (0 | 1)
 *   [42] aspectScaleX (0.5..2.0)
 *   [43] aspectScaleY (0.5..2.0)
 *   [44] maskShape (0=none, 1=rounded, 2=squircle, 3=ellipse, 4=diamond, 5=band)
 *   [45] maskRadius (0..0.5)
 *   [46] maskSoftness (0.005..0.35)
 *   [47] maskInset (0..0.35)
 *   [48] frameBorderGlow (0..1.0)
 *   [49] vignetteRadius (0.2..1.2)
 *   [50] vignetteSoftness (0.1..1.0)
 *   [51] temperature (-1..1)
 *   [52] gamma (0.5..2.0)
 *   [53] chromaticAberration (0..1.0)
 *   [54] shaderComplexity (0.25..2.0)
 *   [55..57] shaderSecondaryColor RGB
 *   [58] glassSpecular (0..0.6)
 *   [59] anchorIndex (0..8)
 *   [60..63] reserved (0)
 */
export function packWallpaperUniforms(
  config: WallpaperConfig,
  runtime: UniformRuntimeContext = {},
): number[] {
  const out = new Array<number>(UNIFORM_SLOT_COUNT).fill(0)
  const a = config.appearance
  const isDark = runtime.themeIsDark ?? true
  const fallbackBg = isDark ? { r: 0.06, g: 0.06, b: 0.08 } : { r: 0.96, g: 0.96, b: 0.98 }
  const themeBg = parseHexRgb(runtime.themeBg, fallbackBg)
  const themeAccent = parseHexRgb(runtime.themeAccent, { r: 0.49, g: 0.23, b: 0.93 })
  const primaryRgb = a.shaderColorMode === "custom"
    ? parseHexRgb(a.shaderPrimaryColor, themeAccent)
    : themeAccent
  const secondaryRgb = a.shaderColorMode === "custom"
    ? parseHexRgb(a.shaderSecondaryColor, themeAccent)
    : themeAccent
  const tintRgb = parseHexRgb(a.tintColor, themeAccent)
  const scrimRgb = a.scrimColor === "auto"
    ? themeBg
    : parseHexRgb(a.scrimColor, themeBg)

  let effectiveOpacity = runtime.isSidebarTarget ? a.sidebarOpacity : a.opacity
  let yieldApplied = 0
  if (a.settingsYield && runtime.isSettingsRoute) {
    effectiveOpacity *= a.settingsYieldFactor
    yieldApplied = 1
  }

  const mode = runtime.isTextureActive ? 7 : (SHADER_INDEX_MAP[config.shaderPreset] ?? 0)
  const paused =
    config.paused ||
    (config.performance.pauseOnBlur && runtime.isFocused === false) ||
    (config.performance.pauseOnHidden && runtime.isVisible === false) ||
    (config.performance.respectReducedMotion && runtime.reducedMotion === true)

  out[0] = config.enabled ? 1 : 0
  out[1] = mode
  out[2] = COMPOSITE_INDEX[a.compositeMode] ?? 0
  out[3] = Math.max(0, Math.min(1, effectiveOpacity))
  out[4] = Math.max(0, Math.min(24, a.blur))
  out[5] = Math.max(0, Math.min(1, a.textProtection))
  out[6] = Math.max(0, Math.min(0.9, a.scrimOpacity))
  out[7] = Math.max(0, Math.min(0.6, a.tintStrength))
  out[8] = Math.max(0.2, Math.min(2.0, a.brightness))
  out[9] = Math.max(0.4, Math.min(2.0, a.contrast))
  out[10] = Math.max(0, Math.min(2.0, a.saturation))
  out[11] = (Math.max(-180, Math.min(180, a.hueShift)) * Math.PI) / 180
  out[12] = Math.max(0, Math.min(1, a.vignette))
  out[13] = Math.max(0, Math.min(0.25, a.grain))
  out[14] = Math.max(0, Math.min(1, a.crtScanlines))
  out[15] = FIT_INDEX[a.fit] ?? 0
  out[16] = Math.max(0.25, Math.min(4.0, a.zoom))
  out[17] = Math.max(-1.0, Math.min(1.0, a.panX))
  out[18] = Math.max(-1.0, Math.min(1.0, a.panY))
  out[19] = Math.max(0, Math.min(3.0, a.shaderSpeed))
  out[20] = Math.max(0.25, Math.min(4.0, a.shaderScale))
  out[21] = Math.max(0, Math.min(1, runtime.crossfadeProgress ?? 1))
  out[22] = runtime.hasCrossfadeTex ? 1 : 0
  out[23] = isDark ? 1 : 0
  out[24] = themeBg.r
  out[25] = themeBg.g
  out[26] = themeBg.b
  out[27] = paused ? 0 : 1
  out[28] = primaryRgb.r
  out[29] = primaryRgb.g
  out[30] = primaryRgb.b
  out[31] = runtime.texAspect && Number.isFinite(runtime.texAspect) && runtime.texAspect > 0
    ? runtime.texAspect
    : 16 / 9
  out[32] = tintRgb.r
  out[33] = tintRgb.g
  out[34] = tintRgb.b
  out[35] = yieldApplied
  out[36] = scrimRgb.r
  out[37] = scrimRgb.g
  out[38] = scrimRgb.b
  out[39] = (Math.max(-180, Math.min(180, a.rotationDeg)) * Math.PI) / 180
  out[40] = a.flipX ? 1 : 0
  out[41] = a.flipY ? 1 : 0
  out[42] = Math.max(0.5, Math.min(2.0, a.aspectScaleX))
  out[43] = Math.max(0.5, Math.min(2.0, a.aspectScaleY))
  out[44] = MASK_SHAPE_INDEX[a.maskShape] ?? 0
  out[45] = Math.max(0, Math.min(0.5, a.maskRadius))
  out[46] = Math.max(0.005, Math.min(0.35, a.maskSoftness))
  out[47] = Math.max(0, Math.min(0.35, a.maskInset))
  out[48] = Math.max(0, Math.min(1.0, a.frameBorderGlow))
  out[49] = Math.max(0.2, Math.min(1.2, a.vignetteRadius))
  out[50] = Math.max(0.1, Math.min(1.0, a.vignetteSoftness))
  out[51] = Math.max(-1.0, Math.min(1.0, a.temperature))
  out[52] = Math.max(0.5, Math.min(2.0, a.gamma))
  out[53] = Math.max(0, Math.min(1.0, a.chromaticAberration))
  out[54] = Math.max(0.25, Math.min(2.0, a.shaderComplexity))
  out[55] = secondaryRgb.r
  out[56] = secondaryRgb.g
  out[57] = secondaryRgb.b
  out[58] = Math.max(0, Math.min(0.6, a.glassSpecular))
  out[59] = ANCHOR_INDEX[a.anchor] ?? 0

  for (let i = 0; i < UNIFORM_SLOT_COUNT; i += 1) {
    if (!Number.isFinite(out[i])) out[i] = 0
  }
  return out
}
