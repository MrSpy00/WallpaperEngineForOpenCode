import { DEFAULT_PRESET_ID, DEFAULT_PRESET_NAME, PRESET_FORMAT } from "./meta.js"

export const CONFIG_SCHEMA_VERSION = 1

export type WallpaperSourceKind =
  | "shader"
  | "image"
  | "video"
  | "we-video"
  | "we-scene-preview"
  | "url"

export type ShaderPresetId =
  | "aurora"
  | "nebula"
  | "matrix"
  | "silk"
  | "synthwave"
  | "bokeh"
  | "breathing-mesh"

export type CompositeMode =
  | "smart-glass"
  | "adaptive-readability"
  | "chroma-key"
  | "soft-blend"

export type RegionMode =
  | "window"
  | "content-and-sidebar"
  | "content"
  | "sidebar"
  | "timeline"

export type FitMode = "fill" | "fit" | "stretch" | "tile" | "center"
export type AnchorMode =
  | "center"
  | "top"
  | "bottom"
  | "left"
  | "right"
  | "top-left"
  | "top-right"
  | "bottom-left"
  | "bottom-right"
export type MaskShape = "none" | "rounded" | "squircle" | "ellipse" | "diamond" | "band"
export type ShaderColorMode = "theme" | "custom"
export type TitlebarPillStyle = "compact" | "icon" | "status"
export type RotationOrder = "sequential" | "shuffle"
export type LanguagePreference = "auto" | "en" | "tr"
export type VideoFps = 15 | 24 | 30 | 60
export type MaxImageDimension = 1280 | 1920 | 2560 | 3840
export type VideoMaxWidth = 640 | 960 | 1280 | 1920

export interface AppearanceConfig {
  region: RegionMode
  compositeMode: CompositeMode
  opacity: number
  sidebarOpacity: number
  blur: number
  textProtection: number
  scrimOpacity: number
  scrimColor: string
  tintColor: string
  tintStrength: number
  glassSpecular: number
  brightness: number
  contrast: number
  saturation: number
  gamma: number
  temperature: number
  hueShift: number
  vignette: number
  vignetteRadius: number
  vignetteSoftness: number
  chromaticAberration: number
  grain: number
  crtScanlines: number
  fit: FitMode
  anchor: AnchorMode
  zoom: number
  aspectScaleX: number
  aspectScaleY: number
  panX: number
  panY: number
  rotationDeg: number
  flipX: boolean
  flipY: boolean
  maskShape: MaskShape
  maskRadius: number
  maskSoftness: number
  maskInset: number
  frameBorderGlow: number
  shaderSpeed: number
  shaderScale: number
  shaderComplexity: number
  shaderColorMode: ShaderColorMode
  shaderPrimaryColor: string
  shaderSecondaryColor: string
  settingsYield: boolean
  settingsYieldFactor: number
  crossfadeMs: number
}

export interface PerformanceConfig {
  pauseOnBlur: boolean
  pauseOnHidden: boolean
  respectReducedMotion: boolean
  videoFps: VideoFps
  maxImageDimension: MaxImageDimension
  videoMaxWidth: VideoMaxWidth
  idleStaticClock: boolean
}

export interface RotationConfig {
  enabled: boolean
  intervalMinutes: number
  order: RotationOrder
  includeTypes: WallpaperSourceKind[]
}

export interface UiConfig {
  showTitlebarPill: boolean
  titlebarPillStyle: TitlebarPillStyle
  tuiHomeBanner: boolean
  tuiStatusBadge: boolean
  language: LanguagePreference
}

export interface WallpaperItem {
  id: string
  title: string
  kind: WallpaperSourceKind
  source: "builtin" | "steam-workshop" | "steam-default" | "steam-myprojects" | "local" | "custom-folder" | "url"
  filePath?: string
  previewPath?: string
  url?: string
  workshopId?: string
  originalType?: string
  tags: string[]
  contentRating?: string
  sizeBytes?: number
  addedAt: number
}

export interface LibraryConfig {
  customFolders: string[]
  hiddenIds: string[]
  favoriteIds: string[]
  importedItems: WallpaperItem[]
}

export interface WallpaperConfig {
  schemaVersion: number
  enabled: boolean
  paused: boolean
  activeId: string
  activeKind: WallpaperSourceKind
  shaderPreset: ShaderPresetId
  darkWallpaperId: string
  lightWallpaperId: string
  autoThemeFollow: boolean
  appearance: AppearanceConfig
  performance: PerformanceConfig
  rotation: RotationConfig
  ui: UiConfig
  library: LibraryConfig
}

export interface BuiltInShaderInfo {
  id: ShaderPresetId
  index: number
  name: string
  description: string
  accent: string
  tags: string[]
  animated: boolean
}

export interface PresetRecord {
  id: string
  name: string
  description: string
  builtIn: boolean
  activeKind?: WallpaperSourceKind
  shaderPreset?: ShaderPresetId
  appearance: Partial<AppearanceConfig>
  performance?: Partial<PerformanceConfig>
  createdAt?: number
}

export interface ExportedPresetEnvelope {
  format: typeof PRESET_FORMAT
  schemaVersion: number
  name: string
  description?: string
  activeKind?: WallpaperSourceKind
  shaderPreset?: ShaderPresetId
  appearance: Partial<AppearanceConfig>
  performance?: Partial<PerformanceConfig>
}

export const BUILT_IN_SHADERS: readonly BuiltInShaderInfo[] = [
  {
    id: "aurora",
    index: 0,
    name: "Aurora",
    description: "Flowing polar ribbons tuned to your active theme palette.",
    accent: "#38bdf8",
    tags: ["shader", "animated", "calm", "dark"],
    animated: true,
  },
  {
    id: "nebula",
    index: 1,
    name: "Nebula",
    description: "Layered deep-space FBM gas clouds with soft parallax drift.",
    accent: "#a78bfa",
    tags: ["shader", "animated", "space", "dark"],
    animated: true,
  },
  {
    id: "matrix",
    index: 2,
    name: "Matrix",
    description: "Deterministic falling signal columns with subtle phosphor decay.",
    accent: "#34d399",
    tags: ["shader", "animated", "cyber", "dark"],
    animated: true,
  },
  {
    id: "silk",
    index: 3,
    name: "Silk",
    description: "Smooth liquid-glass waves with low-frequency specular sheen.",
    accent: "#60a5fa",
    tags: ["shader", "animated", "glass", "minimal"],
    animated: true,
  },
  {
    id: "synthwave",
    index: 4,
    name: "Synthwave",
    description: "Retro horizon grid with glowing sun bands and atmospheric haze.",
    accent: "#f472b6",
    tags: ["shader", "animated", "retro", "dark"],
    animated: true,
  },
  {
    id: "bokeh",
    index: 5,
    name: "Bokeh",
    description: "Soft floating optical discs with shallow depth-of-field warmth.",
    accent: "#fbbf24",
    tags: ["shader", "animated", "warm", "ambient"],
    animated: true,
  },
  {
    id: "breathing-mesh",
    index: 6,
    name: "Breathing Mesh",
    description: "Minimal architectural mesh gradient that gently breathes over time.",
    accent: "#818cf8",
    tags: ["shader", "animated", "minimal", "light"],
    animated: true,
  },
] as const

export const SHADER_INDEX_MAP: Record<ShaderPresetId, number> = {
  aurora: 0,
  nebula: 1,
  matrix: 2,
  silk: 3,
  synthwave: 4,
  bokeh: 5,
  "breathing-mesh": 6,
}

export const BUILT_IN_PRESETS: readonly PresetRecord[] = [
  {
    id: DEFAULT_PRESET_ID,
    name: DEFAULT_PRESET_NAME,
    description: "Balanced dark liquid glass with sharp code readability.",
    builtIn: true,
    activeKind: "shader",
    shaderPreset: "aurora",
    appearance: {
      region: "window",
      compositeMode: "smart-glass",
      opacity: 0.48,
      sidebarOpacity: 0.34,
      blur: 0,
      textProtection: 0.78,
      scrimOpacity: 0.16,
      scrimColor: "auto",
      tintColor: "#7c3aed",
      tintStrength: 0.08,
      glassSpecular: 0.08,
      brightness: 0.98,
      contrast: 1.05,
      saturation: 1.08,
      gamma: 1.0,
      temperature: 0,
      hueShift: 0,
      vignette: 0.28,
      vignetteRadius: 0.65,
      vignetteSoftness: 0.55,
      chromaticAberration: 0,
      grain: 0.02,
      crtScanlines: 0,
      maskShape: "none",
      frameBorderGlow: 0,
      shaderSpeed: 0.7,
      shaderScale: 1.0,
      shaderComplexity: 1.0,
      shaderColorMode: "theme",
    },
  },
  {
    id: "cyber-matrix",
    name: "cyber matrix",
    description: "Crisp emerald signal rain with subtle CRT texture.",
    builtIn: true,
    activeKind: "shader",
    shaderPreset: "matrix",
    appearance: {
      region: "window",
      compositeMode: "adaptive-readability",
      opacity: 0.34,
      sidebarOpacity: 0.24,
      blur: 2,
      textProtection: 0.8,
      scrimOpacity: 0.32,
      scrimColor: "#04120c",
      tintColor: "#10b981",
      tintStrength: 0.12,
      glassSpecular: 0.04,
      brightness: 0.92,
      contrast: 1.16,
      saturation: 1.18,
      gamma: 1.02,
      temperature: -0.15,
      hueShift: 0,
      vignette: 0.42,
      vignetteRadius: 0.6,
      vignetteSoftness: 0.5,
      chromaticAberration: 0.12,
      grain: 0.03,
      crtScanlines: 0.18,
      maskShape: "none",
      frameBorderGlow: 0.1,
      shaderSpeed: 0.85,
      shaderScale: 1.15,
      shaderComplexity: 1.2,
      shaderColorMode: "custom",
      shaderPrimaryColor: "#10b981",
      shaderSecondaryColor: "#34d399",
    },
  },
  {
    id: "nordic-aurora",
    name: "nordic aurora",
    description: "Calm cyan-indigo polar light designed for long sessions.",
    builtIn: true,
    activeKind: "shader",
    shaderPreset: "aurora",
    appearance: {
      region: "window",
      compositeMode: "smart-glass",
      opacity: 0.42,
      sidebarOpacity: 0.32,
      blur: 8,
      textProtection: 0.68,
      scrimOpacity: 0.2,
      scrimColor: "auto",
      tintColor: "#38bdf8",
      tintStrength: 0.1,
      glassSpecular: 0.12,
      brightness: 1.04,
      contrast: 1.04,
      saturation: 1.12,
      gamma: 1.0,
      temperature: -0.2,
      hueShift: 0,
      vignette: 0.22,
      vignetteRadius: 0.72,
      vignetteSoftness: 0.6,
      chromaticAberration: 0,
      grain: 0.015,
      crtScanlines: 0,
      maskShape: "none",
      frameBorderGlow: 0,
      shaderSpeed: 0.5,
      shaderScale: 0.95,
      shaderComplexity: 1.0,
      shaderColorMode: "custom",
      shaderPrimaryColor: "#38bdf8",
      shaderSecondaryColor: "#818cf8",
    },
  },
  {
    id: "deep-nebula",
    name: "deep nebula",
    description: "Rich violet space clouds with deep cinema vignette.",
    builtIn: true,
    activeKind: "shader",
    shaderPreset: "nebula",
    appearance: {
      region: "window",
      compositeMode: "smart-glass",
      opacity: 0.4,
      sidebarOpacity: 0.3,
      blur: 5,
      textProtection: 0.74,
      scrimOpacity: 0.24,
      scrimColor: "#0a0616",
      tintColor: "#8b5cf6",
      tintStrength: 0.14,
      glassSpecular: 0.06,
      brightness: 1.02,
      contrast: 1.1,
      saturation: 1.2,
      gamma: 1.0,
      temperature: -0.1,
      hueShift: 0,
      vignette: 0.38,
      vignetteRadius: 0.58,
      vignetteSoftness: 0.55,
      chromaticAberration: 0.06,
      grain: 0.025,
      crtScanlines: 0,
      maskShape: "none",
      frameBorderGlow: 0,
      shaderSpeed: 0.55,
      shaderScale: 1.1,
      shaderComplexity: 1.35,
      shaderColorMode: "custom",
      shaderPrimaryColor: "#a78bfa",
      shaderSecondaryColor: "#38bdf8",
    },
  },
  {
    id: "minimal-frosted",
    name: "minimal frosted",
    description: "Ultra-soft silk waves with heavy glass frosting.",
    builtIn: true,
    activeKind: "shader",
    shaderPreset: "silk",
    appearance: {
      region: "content-and-sidebar",
      compositeMode: "soft-blend",
      opacity: 0.26,
      sidebarOpacity: 0.18,
      blur: 14,
      textProtection: 0.78,
      scrimOpacity: 0.18,
      scrimColor: "auto",
      tintColor: "#64748b",
      tintStrength: 0.04,
      glassSpecular: 0.16,
      brightness: 1.0,
      contrast: 1.0,
      saturation: 0.85,
      gamma: 1.0,
      temperature: 0,
      hueShift: 0,
      vignette: 0.14,
      vignetteRadius: 0.75,
      vignetteSoftness: 0.65,
      chromaticAberration: 0,
      grain: 0.01,
      crtScanlines: 0,
      maskShape: "none",
      frameBorderGlow: 0,
      shaderSpeed: 0.35,
      shaderScale: 0.85,
      shaderComplexity: 0.8,
      shaderColorMode: "theme",
    },
  },
  {
    id: "crisp-focus",
    name: "crisp focus",
    description: "Subtle breathing mesh optimized for maximum focus and low GPU load.",
    builtIn: true,
    activeKind: "shader",
    shaderPreset: "breathing-mesh",
    appearance: {
      region: "content",
      compositeMode: "adaptive-readability",
      opacity: 0.2,
      sidebarOpacity: 0.12,
      blur: 4,
      textProtection: 0.86,
      scrimOpacity: 0.3,
      scrimColor: "auto",
      tintColor: "#6366f1",
      tintStrength: 0.04,
      glassSpecular: 0,
      brightness: 0.96,
      contrast: 1.02,
      saturation: 0.9,
      gamma: 1.0,
      temperature: 0,
      hueShift: 0,
      vignette: 0.18,
      vignetteRadius: 0.7,
      vignetteSoftness: 0.6,
      chromaticAberration: 0,
      grain: 0,
      crtScanlines: 0,
      maskShape: "none",
      frameBorderGlow: 0,
      shaderSpeed: 0.25,
      shaderScale: 0.9,
      shaderComplexity: 0.7,
      shaderColorMode: "theme",
    },
  },
  {
    id: "prism-squircle-glass",
    name: "prism squircle glass",
    description: "Framed squircle glass cutout with subtle specular edge glow.",
    builtIn: true,
    activeKind: "shader",
    shaderPreset: "synthwave",
    appearance: {
      region: "window",
      compositeMode: "smart-glass",
      opacity: 0.38,
      sidebarOpacity: 0.22,
      blur: 4,
      textProtection: 0.74,
      scrimOpacity: 0.22,
      scrimColor: "#0a0616",
      tintColor: "#f472b6",
      tintStrength: 0.08,
      glassSpecular: 0.24,
      brightness: 1.0,
      contrast: 1.08,
      saturation: 1.15,
      gamma: 1.0,
      temperature: 0.08,
      hueShift: 0,
      vignette: 0.26,
      vignetteRadius: 0.68,
      vignetteSoftness: 0.55,
      chromaticAberration: 0.14,
      grain: 0.015,
      crtScanlines: 0.08,
      maskShape: "squircle",
      maskRadius: 0.14,
      maskSoftness: 0.05,
      maskInset: 0.03,
      frameBorderGlow: 0.42,
      shaderSpeed: 0.65,
      shaderScale: 1.0,
      shaderComplexity: 1.1,
      shaderColorMode: "custom",
      shaderPrimaryColor: "#f472b6",
      shaderSecondaryColor: "#38bdf8",
    },
  },
  {
    id: "cinematic-warm-film",
    name: "cinematic warm film",
    description: "Warm golden bokeh with soft elliptical frame and film grain.",
    builtIn: true,
    activeKind: "shader",
    shaderPreset: "bokeh",
    appearance: {
      region: "window",
      compositeMode: "soft-blend",
      opacity: 0.34,
      sidebarOpacity: 0.24,
      blur: 6,
      textProtection: 0.76,
      scrimOpacity: 0.24,
      scrimColor: "#140e08",
      tintColor: "#fbbf24",
      tintStrength: 0.08,
      glassSpecular: 0.1,
      brightness: 0.98,
      contrast: 1.08,
      saturation: 0.96,
      gamma: 1.05,
      temperature: 0.32,
      hueShift: -4,
      vignette: 0.42,
      vignetteRadius: 0.6,
      vignetteSoftness: 0.62,
      chromaticAberration: 0.08,
      grain: 0.045,
      crtScanlines: 0,
      maskShape: "ellipse",
      maskRadius: 0.16,
      maskSoftness: 0.18,
      maskInset: 0.02,
      frameBorderGlow: 0.16,
      shaderSpeed: 0.45,
      shaderScale: 1.05,
      shaderComplexity: 1.25,
      shaderColorMode: "custom",
      shaderPrimaryColor: "#fbbf24",
      shaderSecondaryColor: "#fb7185",
    },
  },
] as const

const VALID_KINDS = new Set<WallpaperSourceKind>([
  "shader",
  "image",
  "video",
  "we-video",
  "we-scene-preview",
  "url",
])
const VALID_SHADERS = new Set<ShaderPresetId>([
  "aurora",
  "nebula",
  "matrix",
  "silk",
  "synthwave",
  "bokeh",
  "breathing-mesh",
])
const VALID_COMPOSITES = new Set<CompositeMode>([
  "smart-glass",
  "adaptive-readability",
  "chroma-key",
  "soft-blend",
])
const VALID_REGIONS = new Set<RegionMode>([
  "window",
  "content-and-sidebar",
  "content",
  "sidebar",
  "timeline",
])
const VALID_FITS = new Set<FitMode>(["fill", "fit", "stretch", "tile", "center"])
const VALID_ANCHORS = new Set<AnchorMode>([
  "center",
  "top",
  "bottom",
  "left",
  "right",
  "top-left",
  "top-right",
  "bottom-left",
  "bottom-right",
])
const VALID_MASK_SHAPES = new Set<MaskShape>([
  "none",
  "rounded",
  "squircle",
  "ellipse",
  "diamond",
  "band",
])
const VALID_SHADER_COLOR_MODES = new Set<ShaderColorMode>(["theme", "custom"])
const VALID_PILL_STYLES = new Set<TitlebarPillStyle>(["compact", "icon", "status"])
const VALID_ORDERS = new Set<RotationOrder>(["sequential", "shuffle"])
const VALID_LANGS = new Set<LanguagePreference>(["auto", "en", "tr"])
const VALID_VIDEO_FPS = new Set<VideoFps>([15, 24, 30, 60])
const VALID_MAX_IMG = new Set<MaxImageDimension>([1280, 1920, 2560, 3840])
const VALID_VIDEO_WIDTH = new Set<VideoMaxWidth>([640, 960, 1280, 1920])
const HEX_COLOR_RE = /^#[0-9a-fA-F]{6}$/

export function clampNumber(value: unknown, min: number, max: number, fallback: number): number {
  if (typeof value !== "number" || !Number.isFinite(value)) return fallback
  if (value < min) return min
  if (value > max) return max
  return value
}

function asEnum<T extends string>(value: unknown, allowed: Set<T>, fallback: T): T {
  return typeof value === "string" && allowed.has(value as T) ? (value as T) : fallback
}

function asBoolean(value: unknown, fallback: boolean): boolean {
  return typeof value === "boolean" ? value : fallback
}

function asString(value: unknown, fallback: string): string {
  return typeof value === "string" ? value : fallback
}

function asHexColor(value: unknown, fallback: string, allowAuto = false): string {
  if (typeof value !== "string") return fallback
  const trimmed = value.trim()
  if (allowAuto && trimmed === "auto") return "auto"
  return HEX_COLOR_RE.test(trimmed) ? trimmed.toLowerCase() : fallback
}

function asStringArray(value: unknown, fallback: string[] = []): string[] {
  if (!Array.isArray(value)) return [...fallback]
  const seen = new Set<string>()
  const out: string[] = []
  for (const item of value) {
    if (typeof item === "string" && item.trim().length > 0 && !seen.has(item)) {
      seen.add(item)
      out.push(item)
    }
  }
  return out
}

function normalizeImportedItem(raw: unknown): WallpaperItem | null {
  if (!raw || typeof raw !== "object") return null
  const r = raw as Record<string, unknown>
  if (typeof r.id !== "string" || r.id.length === 0) return null
  if (typeof r.title !== "string" || r.title.length === 0) return null
  const kind = asEnum(r.kind, VALID_KINDS, "image")
  const sourceAllowed = new Set<WallpaperItem["source"]>([
    "builtin",
    "steam-workshop",
    "steam-default",
    "steam-myprojects",
    "local",
    "custom-folder",
    "url",
  ])
  const source = asEnum(r.source, sourceAllowed, "local")
  const item: WallpaperItem = {
    id: r.id,
    title: r.title,
    kind,
    source,
    tags: asStringArray(r.tags),
    addedAt: clampNumber(r.addedAt, 0, Number.MAX_SAFE_INTEGER, Date.now()),
  }
  if (typeof r.filePath === "string" && r.filePath.length > 0) item.filePath = r.filePath
  if (typeof r.previewPath === "string" && r.previewPath.length > 0) item.previewPath = r.previewPath
  if (typeof r.url === "string" && r.url.length > 0) item.url = r.url
  if (typeof r.workshopId === "string" && r.workshopId.length > 0) item.workshopId = r.workshopId
  if (typeof r.originalType === "string" && r.originalType.length > 0) item.originalType = r.originalType
  if (typeof r.contentRating === "string" && r.contentRating.length > 0) item.contentRating = r.contentRating
  if (typeof r.sizeBytes === "number" && Number.isFinite(r.sizeBytes) && r.sizeBytes >= 0) {
    item.sizeBytes = Math.floor(r.sizeBytes)
  }
  return item
}

export function createDefaultConfig(): WallpaperConfig {
  return {
    schemaVersion: CONFIG_SCHEMA_VERSION,
    enabled: true,
    paused: false,
    activeId: "shader:aurora",
    activeKind: "shader",
    shaderPreset: "aurora",
    darkWallpaperId: "shader:aurora",
    lightWallpaperId: "shader:breathing-mesh",
    autoThemeFollow: false,
    appearance: {
      region: "window",
      compositeMode: "smart-glass",
      opacity: 0.48,
      sidebarOpacity: 0.34,
      blur: 0,
      textProtection: 0.78,
      scrimOpacity: 0.16,
      scrimColor: "auto",
      tintColor: "#7c3aed",
      tintStrength: 0.08,
      glassSpecular: 0,
      brightness: 1.0,
      contrast: 1.04,
      saturation: 1.05,
      gamma: 1.0,
      temperature: 0,
      hueShift: 0,
      vignette: 0.28,
      vignetteRadius: 0.65,
      vignetteSoftness: 0.55,
      chromaticAberration: 0,
      grain: 0.02,
      crtScanlines: 0,
      fit: "fill",
      anchor: "center",
      zoom: 1.0,
      aspectScaleX: 1.0,
      aspectScaleY: 1.0,
      panX: 0,
      panY: 0,
      rotationDeg: 0,
      flipX: false,
      flipY: false,
      maskShape: "none",
      maskRadius: 0.08,
      maskSoftness: 0.04,
      maskInset: 0,
      frameBorderGlow: 0,
      shaderSpeed: 0.7,
      shaderScale: 1.0,
      shaderComplexity: 1.0,
      shaderColorMode: "theme",
      shaderPrimaryColor: "#38bdf8",
      shaderSecondaryColor: "#a78bfa",
      settingsYield: true,
      settingsYieldFactor: 0.65,
      crossfadeMs: 450,
    },
    performance: {
      pauseOnBlur: true,
      pauseOnHidden: true,
      respectReducedMotion: true,
      videoFps: 24,
      maxImageDimension: 2560,
      videoMaxWidth: 1280,
      idleStaticClock: true,
    },
    rotation: {
      enabled: false,
      intervalMinutes: 30,
      order: "sequential",
      includeTypes: ["shader", "image", "video", "we-video", "we-scene-preview"],
    },
    ui: {
      showTitlebarPill: true,
      titlebarPillStyle: "compact",
      tuiHomeBanner: true,
      tuiStatusBadge: true,
      language: "auto",
    },
    library: {
      customFolders: [],
      hiddenIds: [],
      favoriteIds: [],
      importedItems: [],
    },
  }
}

export function normalizeAppearance(
  raw: unknown,
  base: AppearanceConfig = createDefaultConfig().appearance,
): AppearanceConfig {
  const r = raw && typeof raw === "object" ? (raw as Record<string, unknown>) : {}
  return {
    region: asEnum(r.region, VALID_REGIONS, base.region),
    compositeMode: asEnum(r.compositeMode, VALID_COMPOSITES, base.compositeMode),
    opacity: clampNumber(r.opacity, 0, 1, base.opacity),
    sidebarOpacity: clampNumber(r.sidebarOpacity, 0, 1, base.sidebarOpacity),
    blur: clampNumber(r.blur, 0, 24, base.blur),
    textProtection: clampNumber(r.textProtection, 0, 1, base.textProtection),
    scrimOpacity: clampNumber(r.scrimOpacity, 0, 0.9, base.scrimOpacity),
    scrimColor: asHexColor(r.scrimColor, base.scrimColor, true),
    tintColor: asHexColor(r.tintColor, base.tintColor, false),
    tintStrength: clampNumber(r.tintStrength, 0, 0.6, base.tintStrength),
    glassSpecular: clampNumber(r.glassSpecular, 0, 0.6, base.glassSpecular),
    brightness: clampNumber(r.brightness, 0.2, 2.0, base.brightness),
    contrast: clampNumber(r.contrast, 0.4, 2.0, base.contrast),
    saturation: clampNumber(r.saturation, 0, 2.0, base.saturation),
    gamma: clampNumber(r.gamma, 0.5, 2.0, base.gamma),
    temperature: clampNumber(r.temperature, -1, 1, base.temperature),
    hueShift: clampNumber(r.hueShift, -180, 180, base.hueShift),
    vignette: clampNumber(r.vignette, 0, 1, base.vignette),
    vignetteRadius: clampNumber(r.vignetteRadius, 0.2, 1.2, base.vignetteRadius),
    vignetteSoftness: clampNumber(r.vignetteSoftness, 0.1, 1.0, base.vignetteSoftness),
    chromaticAberration: clampNumber(r.chromaticAberration, 0, 1.0, base.chromaticAberration),
    grain: clampNumber(r.grain, 0, 0.25, base.grain),
    crtScanlines: clampNumber(r.crtScanlines, 0, 1, base.crtScanlines),
    fit: asEnum(r.fit, VALID_FITS, base.fit),
    anchor: asEnum(r.anchor, VALID_ANCHORS, base.anchor),
    zoom: clampNumber(r.zoom, 0.25, 4.0, base.zoom),
    aspectScaleX: clampNumber(r.aspectScaleX, 0.5, 2.0, base.aspectScaleX),
    aspectScaleY: clampNumber(r.aspectScaleY, 0.5, 2.0, base.aspectScaleY),
    panX: clampNumber(r.panX, -1.0, 1.0, base.panX),
    panY: clampNumber(r.panY, -1.0, 1.0, base.panY),
    rotationDeg: clampNumber(r.rotationDeg, -180, 180, base.rotationDeg),
    flipX: asBoolean(r.flipX, base.flipX),
    flipY: asBoolean(r.flipY, base.flipY),
    maskShape: asEnum(r.maskShape, VALID_MASK_SHAPES, base.maskShape),
    maskRadius: clampNumber(r.maskRadius, 0, 0.5, base.maskRadius),
    maskSoftness: clampNumber(r.maskSoftness, 0.005, 0.35, base.maskSoftness),
    maskInset: clampNumber(r.maskInset, 0, 0.35, base.maskInset),
    frameBorderGlow: clampNumber(r.frameBorderGlow, 0, 1.0, base.frameBorderGlow),
    shaderSpeed: clampNumber(r.shaderSpeed, 0, 3.0, base.shaderSpeed),
    shaderScale: clampNumber(r.shaderScale, 0.25, 4.0, base.shaderScale),
    shaderComplexity: clampNumber(r.shaderComplexity, 0.25, 2.0, base.shaderComplexity),
    shaderColorMode: asEnum(r.shaderColorMode, VALID_SHADER_COLOR_MODES, base.shaderColorMode),
    shaderPrimaryColor: asHexColor(r.shaderPrimaryColor, base.shaderPrimaryColor, false),
    shaderSecondaryColor: asHexColor(r.shaderSecondaryColor, base.shaderSecondaryColor, false),
    settingsYield: asBoolean(r.settingsYield, base.settingsYield),
    settingsYieldFactor: clampNumber(r.settingsYieldFactor, 0.1, 1.0, base.settingsYieldFactor),
    crossfadeMs: Math.round(clampNumber(r.crossfadeMs, 0, 2000, base.crossfadeMs)),
  }
}

export function normalizePerformance(
  raw: unknown,
  base: PerformanceConfig = createDefaultConfig().performance,
): PerformanceConfig {
  const r = raw && typeof raw === "object" ? (raw as Record<string, unknown>) : {}
  const videoFps = VALID_VIDEO_FPS.has(r.videoFps as VideoFps)
    ? (r.videoFps as VideoFps)
    : base.videoFps
  const maxImageDimension = VALID_MAX_IMG.has(r.maxImageDimension as MaxImageDimension)
    ? (r.maxImageDimension as MaxImageDimension)
    : base.maxImageDimension
  const videoMaxWidth = VALID_VIDEO_WIDTH.has(r.videoMaxWidth as VideoMaxWidth)
    ? (r.videoMaxWidth as VideoMaxWidth)
    : base.videoMaxWidth
  return {
    pauseOnBlur: asBoolean(r.pauseOnBlur, base.pauseOnBlur),
    pauseOnHidden: asBoolean(r.pauseOnHidden, base.pauseOnHidden),
    respectReducedMotion: asBoolean(r.respectReducedMotion, base.respectReducedMotion),
    videoFps,
    maxImageDimension,
    videoMaxWidth,
    idleStaticClock: asBoolean(r.idleStaticClock, base.idleStaticClock),
  }
}

export function normalizeConfig(raw: unknown): WallpaperConfig {
  const d = createDefaultConfig()
  if (!raw || typeof raw !== "object") return d
  const r = raw as Record<string, unknown>

  const rotRaw = r.rotation && typeof r.rotation === "object" ? (r.rotation as Record<string, unknown>) : {}
  const includeTypesRaw = Array.isArray(rotRaw.includeTypes)
    ? rotRaw.includeTypes.filter((t): t is WallpaperSourceKind => VALID_KINDS.has(t as WallpaperSourceKind))
    : d.rotation.includeTypes
  const includeTypes = includeTypesRaw.length > 0 ? Array.from(new Set(includeTypesRaw)) : d.rotation.includeTypes

  const uiRaw = r.ui && typeof r.ui === "object" ? (r.ui as Record<string, unknown>) : {}
  const libRaw = r.library && typeof r.library === "object" ? (r.library as Record<string, unknown>) : {}
  const importedItems: WallpaperItem[] = []
  if (Array.isArray(libRaw.importedItems)) {
    const seen = new Set<string>()
    for (const candidate of libRaw.importedItems) {
      const normalized = normalizeImportedItem(candidate)
      if (normalized && !seen.has(normalized.id)) {
        seen.add(normalized.id)
        importedItems.push(normalized)
      }
    }
  }

  const activeKind = asEnum(r.activeKind, VALID_KINDS, d.activeKind)
  const shaderPreset = asEnum(r.shaderPreset, VALID_SHADERS, d.shaderPreset)

  return {
    schemaVersion: CONFIG_SCHEMA_VERSION,
    enabled: asBoolean(r.enabled, d.enabled),
    paused: asBoolean(r.paused, d.paused),
    activeId: asString(r.activeId, d.activeId) || d.activeId,
    activeKind,
    shaderPreset,
    darkWallpaperId: asString(r.darkWallpaperId, d.darkWallpaperId) || d.darkWallpaperId,
    lightWallpaperId: asString(r.lightWallpaperId, d.lightWallpaperId) || d.lightWallpaperId,
    autoThemeFollow: asBoolean(r.autoThemeFollow, d.autoThemeFollow),
    appearance: normalizeAppearance(r.appearance, d.appearance),
    performance: normalizePerformance(r.performance, d.performance),
    rotation: {
      enabled: asBoolean(rotRaw.enabled, d.rotation.enabled),
      intervalMinutes: Math.round(clampNumber(rotRaw.intervalMinutes, 1, 1440, d.rotation.intervalMinutes)),
      order: asEnum(rotRaw.order, VALID_ORDERS, d.rotation.order),
      includeTypes,
    },
    ui: {
      showTitlebarPill: asBoolean(uiRaw.showTitlebarPill, d.ui.showTitlebarPill),
      titlebarPillStyle: asEnum(uiRaw.titlebarPillStyle, VALID_PILL_STYLES, d.ui.titlebarPillStyle),
      tuiHomeBanner: asBoolean(uiRaw.tuiHomeBanner, d.ui.tuiHomeBanner),
      tuiStatusBadge: asBoolean(uiRaw.tuiStatusBadge, d.ui.tuiStatusBadge),
      language: asEnum(uiRaw.language, VALID_LANGS, d.ui.language),
    },
    library: {
      customFolders: asStringArray(libRaw.customFolders),
      hiddenIds: asStringArray(libRaw.hiddenIds),
      favoriteIds: asStringArray(libRaw.favoriteIds),
      importedItems,
    },
  }
}

export function mergeConfigPatch(current: WallpaperConfig, patch: unknown): WallpaperConfig {
  if (!patch || typeof patch !== "object") return current
  const p = patch as Record<string, unknown>
  return normalizeConfig({
    ...current,
    ...p,
    appearance: p.appearance && typeof p.appearance === "object"
      ? { ...current.appearance, ...(p.appearance as Record<string, unknown>) }
      : current.appearance,
    performance: p.performance && typeof p.performance === "object"
      ? { ...current.performance, ...(p.performance as Record<string, unknown>) }
      : current.performance,
    rotation: p.rotation && typeof p.rotation === "object"
      ? { ...current.rotation, ...(p.rotation as Record<string, unknown>) }
      : current.rotation,
    ui: p.ui && typeof p.ui === "object"
      ? { ...current.ui, ...(p.ui as Record<string, unknown>) }
      : current.ui,
    library: p.library && typeof p.library === "object"
      ? { ...current.library, ...(p.library as Record<string, unknown>) }
      : current.library,
  })
}

export function sanitizePresetForExport(
  config: WallpaperConfig,
  name: string,
  description = "",
): ExportedPresetEnvelope {
  const cleanAppearance: AppearanceConfig = { ...config.appearance }
  const cleanPerf: PerformanceConfig = { ...config.performance }
  return {
    format: PRESET_FORMAT,
    schemaVersion: CONFIG_SCHEMA_VERSION,
    name: (name || "Custom Preset").trim().slice(0, 80),
    description: description.trim().slice(0, 240),
    activeKind: config.activeKind === "shader" ? "shader" : undefined,
    shaderPreset: config.shaderPreset,
    appearance: cleanAppearance,
    performance: cleanPerf,
  }
}

export function parseImportedPreset(jsonText: string): { ok: true; preset: PresetRecord } | { ok: false; error: string } {
  if (typeof jsonText !== "string" || jsonText.trim().length === 0) {
    return { ok: false, error: "Empty preset JSON." }
  }
  let parsed: unknown
  try {
    parsed = JSON.parse(jsonText.replace(/^\uFEFF/, ""))
  } catch (err) {
    return { ok: false, error: `Invalid JSON: ${err instanceof Error ? err.message : String(err)}` }
  }
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
    return { ok: false, error: "Preset must be a JSON object." }
  }
  const obj = parsed as Record<string, unknown>
  if (obj.format && obj.format !== PRESET_FORMAT) {
    return { ok: false, error: "Unsupported preset format." }
  }
  const name = typeof obj.name === "string" && obj.name.trim().length > 0
    ? obj.name.trim().slice(0, 80)
    : "Imported Preset"
  const description = typeof obj.description === "string"
    ? obj.description.trim().slice(0, 240)
    : ""
  const base = createDefaultConfig()
  const appearance = normalizeAppearance(obj.appearance, base.appearance)
  const performance = obj.performance
    ? normalizePerformance(obj.performance, base.performance)
    : undefined
  const shaderPreset = obj.shaderPreset !== undefined
    ? asEnum(obj.shaderPreset, VALID_SHADERS, base.shaderPreset)
    : undefined
  const slug = name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "") || "imported"
  return {
    ok: true,
    preset: {
      id: `custom:${slug}-${Date.now().toString(36)}`,
      name,
      description,
      builtIn: false,
      activeKind: shaderPreset ? "shader" : undefined,
      shaderPreset,
      appearance,
      performance,
      createdAt: Date.now(),
    },
  }
}

export function getBuiltInShaderItems(): WallpaperItem[] {
  return BUILT_IN_SHADERS.map((s) => ({
    id: `shader:${s.id}`,
    title: s.name,
    kind: "shader" as const,
    source: "builtin" as const,
    tags: [...s.tags],
    addedAt: 0,
  }))
}
