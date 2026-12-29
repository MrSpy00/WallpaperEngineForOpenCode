// Shared standalone constants, defaults, shaders, presets, and uniform packer for OpenCode Desktop (CommonJS).

const APP_NAME = "WallpaperEngineForOpenCode";
const DISPLAY_NAME = "Wallpaper Engine For OpenCode";
const PLUGIN_ID = "wallpaper-engine-for-opencode";
const DESKTOP_PLUGIN_ID = "wallpaper-engine-for-opencode";
const SETTINGS_PAGE_ID = "wallpaper-engine";
const TITLEBAR_ITEM_ID = "wallpaper";
const TITLEBAR_ANCHOR_KEY = `plugin-titlebar-${DESKTOP_PLUGIN_ID}.${TITLEBAR_ITEM_ID}`;
const PRESET_FORMAT = "wallpaper-engine-for-opencode-preset";
const PRESET_EXPORT_FILENAME = "wallpaper-engine-for-opencode-preset.json";
const DEFAULT_EXPORT_PRESET_NAME = `${DISPLAY_NAME} Preset`;
const STEAM_APP_ID = "431960";

const BUILT_IN_SHADERS = [
  { id: "aurora", index: 0, name: "Aurora", accent: "#38bdf8" },
  { id: "nebula", index: 1, name: "Nebula", accent: "#a78bfa" },
  { id: "matrix", index: 2, name: "Matrix", accent: "#34d399" },
  { id: "silk", index: 3, name: "Silk", accent: "#60a5fa" },
  { id: "synthwave", index: 4, name: "Synthwave", accent: "#f472b6" },
  { id: "bokeh", index: 5, name: "Bokeh", accent: "#fbbf24" },
  { id: "breathing-mesh", index: 6, name: "Breathing Mesh", accent: "#818cf8" },
];

const SHADER_INDEX = {
  aurora: 0,
  nebula: 1,
  matrix: 2,
  silk: 3,
  synthwave: 4,
  bokeh: 5,
  "breathing-mesh": 6,
};

const COMPOSITE_INDEX = {
  "smart-glass": 0,
  "adaptive-readability": 1,
  "chroma-key": 2,
  "soft-blend": 3,
};

const FIT_INDEX = {
  fill: 0,
  fit: 1,
  stretch: 2,
  tile: 3,
  center: 4,
};

const ANCHOR_INDEX = {
  center: 0,
  top: 1,
  bottom: 2,
  left: 3,
  right: 4,
  "top-left": 5,
  "top-right": 6,
  "bottom-left": 7,
  "bottom-right": 8,
};

const MASK_SHAPE_INDEX = {
  none: 0,
  rounded: 1,
  squircle: 2,
  ellipse: 3,
  diamond: 4,
  band: 5,
};

const BUILT_IN_PRESETS = [
  {
    id: "obsidian-glass",
    name: "Obsidian Glass",
    builtIn: true,
    activeKind: "shader",
    shaderPreset: "aurora",
    appearance: {
      region: "window", compositeMode: "smart-glass", opacity: 0.36, sidebarOpacity: 0.28,
      blur: 6, textProtection: 0.72, scrimOpacity: 0.25, scrimColor: "auto",
      tintColor: "#7c3aed", tintStrength: 0.08, glassSpecular: 0.08,
      brightness: 0.98, contrast: 1.05, saturation: 1.08, gamma: 1.0, temperature: 0, hueShift: 0,
      vignette: 0.28, vignetteRadius: 0.65, vignetteSoftness: 0.55, chromaticAberration: 0,
      grain: 0.02, crtScanlines: 0, maskShape: "none", frameBorderGlow: 0,
      shaderSpeed: 0.7, shaderScale: 1.0, shaderComplexity: 1.0, shaderColorMode: "theme",
    },
  },
  {
    id: "cyber-matrix",
    name: "cyber matrix",
    builtIn: true,
    activeKind: "shader",
    shaderPreset: "matrix",
    appearance: {
      region: "window", compositeMode: "adaptive-readability", opacity: 0.34, sidebarOpacity: 0.24,
      blur: 2, textProtection: 0.8, scrimOpacity: 0.32, scrimColor: "#04120c",
      tintColor: "#10b981", tintStrength: 0.12, glassSpecular: 0.04,
      brightness: 0.92, contrast: 1.16, saturation: 1.18, gamma: 1.02, temperature: -0.15, hueShift: 0,
      vignette: 0.42, vignetteRadius: 0.6, vignetteSoftness: 0.5, chromaticAberration: 0.12,
      grain: 0.03, crtScanlines: 0.18, maskShape: "none", frameBorderGlow: 0.1,
      shaderSpeed: 0.85, shaderScale: 1.15, shaderComplexity: 1.2, shaderColorMode: "custom",
      shaderPrimaryColor: "#10b981", shaderSecondaryColor: "#34d399",
    },
  },
  {
    id: "nordic-aurora",
    name: "nordic aurora",
    builtIn: true,
    activeKind: "shader",
    shaderPreset: "aurora",
    appearance: {
      region: "window", compositeMode: "smart-glass", opacity: 0.42, sidebarOpacity: 0.32,
      blur: 8, textProtection: 0.68, scrimOpacity: 0.2, scrimColor: "auto",
      tintColor: "#38bdf8", tintStrength: 0.1, glassSpecular: 0.12,
      brightness: 1.04, contrast: 1.04, saturation: 1.12, gamma: 1.0, temperature: -0.2, hueShift: 0,
      vignette: 0.22, vignetteRadius: 0.72, vignetteSoftness: 0.6, chromaticAberration: 0,
      grain: 0.015, crtScanlines: 0, maskShape: "none", frameBorderGlow: 0,
      shaderSpeed: 0.5, shaderScale: 0.95, shaderComplexity: 1.0, shaderColorMode: "custom",
      shaderPrimaryColor: "#38bdf8", shaderSecondaryColor: "#818cf8",
    },
  },
  {
    id: "deep-nebula",
    name: "deep nebula",
    builtIn: true,
    activeKind: "shader",
    shaderPreset: "nebula",
    appearance: {
      region: "window", compositeMode: "smart-glass", opacity: 0.4, sidebarOpacity: 0.3,
      blur: 5, textProtection: 0.74, scrimOpacity: 0.24, scrimColor: "#0a0616",
      tintColor: "#8b5cf6", tintStrength: 0.14, glassSpecular: 0.06,
      brightness: 1.02, contrast: 1.1, saturation: 1.2, gamma: 1.0, temperature: -0.1, hueShift: 0,
      vignette: 0.38, vignetteRadius: 0.58, vignetteSoftness: 0.55, chromaticAberration: 0.06,
      grain: 0.025, crtScanlines: 0, maskShape: "none", frameBorderGlow: 0,
      shaderSpeed: 0.55, shaderScale: 1.1, shaderComplexity: 1.35, shaderColorMode: "custom",
      shaderPrimaryColor: "#a78bfa", shaderSecondaryColor: "#38bdf8",
    },
  },
  {
    id: "minimal-frosted",
    name: "minimal frosted",
    builtIn: true,
    activeKind: "shader",
    shaderPreset: "silk",
    appearance: {
      region: "content-and-sidebar", compositeMode: "soft-blend", opacity: 0.26, sidebarOpacity: 0.18,
      blur: 14, textProtection: 0.78, scrimOpacity: 0.18, scrimColor: "auto",
      tintColor: "#64748b", tintStrength: 0.04, glassSpecular: 0.16,
      brightness: 1.0, contrast: 1.0, saturation: 0.85, gamma: 1.0, temperature: 0, hueShift: 0,
      vignette: 0.14, vignetteRadius: 0.75, vignetteSoftness: 0.65, chromaticAberration: 0,
      grain: 0.01, crtScanlines: 0, maskShape: "none", frameBorderGlow: 0,
      shaderSpeed: 0.35, shaderScale: 0.85, shaderComplexity: 0.8, shaderColorMode: "theme",
    },
  },
  {
    id: "crisp-focus",
    name: "crisp focus",
    builtIn: true,
    activeKind: "shader",
    shaderPreset: "breathing-mesh",
    appearance: {
      region: "content", compositeMode: "adaptive-readability", opacity: 0.2, sidebarOpacity: 0.12,
      blur: 4, textProtection: 0.86, scrimOpacity: 0.3, scrimColor: "auto",
      tintColor: "#6366f1", tintStrength: 0.04, glassSpecular: 0,
      brightness: 0.96, contrast: 1.02, saturation: 0.9, gamma: 1.0, temperature: 0, hueShift: 0,
      vignette: 0.18, vignetteRadius: 0.7, vignetteSoftness: 0.6, chromaticAberration: 0,
      grain: 0, crtScanlines: 0, maskShape: "none", frameBorderGlow: 0,
      shaderSpeed: 0.25, shaderScale: 0.9, shaderComplexity: 0.7, shaderColorMode: "theme",
    },
  },
  {
    id: "prism-squircle-glass",
    name: "prism squircle glass",
    builtIn: true,
    activeKind: "shader",
    shaderPreset: "synthwave",
    appearance: {
      region: "window", compositeMode: "smart-glass", opacity: 0.38, sidebarOpacity: 0.22,
      blur: 4, textProtection: 0.74, scrimOpacity: 0.22, scrimColor: "#0a0616",
      tintColor: "#f472b6", tintStrength: 0.08, glassSpecular: 0.24,
      brightness: 1.0, contrast: 1.08, saturation: 1.15, gamma: 1.0, temperature: 0.08, hueShift: 0,
      vignette: 0.26, vignetteRadius: 0.68, vignetteSoftness: 0.55, chromaticAberration: 0.14,
      grain: 0.015, crtScanlines: 0.08, maskShape: "squircle", maskRadius: 0.14, maskSoftness: 0.05,
      maskInset: 0.03, frameBorderGlow: 0.42,
      shaderSpeed: 0.65, shaderScale: 1.0, shaderComplexity: 1.1, shaderColorMode: "custom",
      shaderPrimaryColor: "#f472b6", shaderSecondaryColor: "#38bdf8",
    },
  },
  {
    id: "cinematic-warm-film",
    name: "cinematic warm film",
    builtIn: true,
    activeKind: "shader",
    shaderPreset: "bokeh",
    appearance: {
      region: "window", compositeMode: "soft-blend", opacity: 0.34, sidebarOpacity: 0.24,
      blur: 6, textProtection: 0.76, scrimOpacity: 0.24, scrimColor: "#140e08",
      tintColor: "#fbbf24", tintStrength: 0.08, glassSpecular: 0.1,
      brightness: 0.98, contrast: 1.08, saturation: 0.96, gamma: 1.05, temperature: 0.32, hueShift: -4,
      vignette: 0.42, vignetteRadius: 0.6, vignetteSoftness: 0.62, chromaticAberration: 0.08,
      grain: 0.045, crtScanlines: 0, maskShape: "ellipse", maskRadius: 0.16, maskSoftness: 0.18,
      maskInset: 0.02, frameBorderGlow: 0.16,
      shaderSpeed: 0.45, shaderScale: 1.05, shaderComplexity: 1.25, shaderColorMode: "custom",
      shaderPrimaryColor: "#fbbf24", shaderSecondaryColor: "#fb7185",
    },
  },
];

function defaultConfig() {
  return {
    schemaVersion: 1,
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
  };
}

function clamp(v, lo, hi, fb) {
  return typeof v === "number" && Number.isFinite(v) ? Math.max(lo, Math.min(hi, v)) : fb;
}

function parseHexRgb(hex, fb) {
  if (typeof hex !== "string") return fb;
  const m = /^#([0-9a-fA-F]{6})/.exec(hex.trim());
  if (!m) return fb;
  const n = parseInt(m[1], 16);
  return { r: ((n >> 16) & 255) / 255, g: ((n >> 8) & 255) / 255, b: (n & 255) / 255 };
}

function mergeConfig(base, raw) {
  const d = defaultConfig();
  const src = raw && typeof raw === "object" ? raw : {};
  const b = base && typeof base === "object" ? base : d;
  return {
    ...d,
    ...b,
    ...src,
    appearance: { ...d.appearance, ...(b.appearance || {}), ...(src.appearance || {}) },
    performance: { ...d.performance, ...(b.performance || {}), ...(src.performance || {}) },
    rotation: { ...d.rotation, ...(b.rotation || {}), ...(src.rotation || {}) },
    ui: { ...d.ui, ...(b.ui || {}), ...(src.ui || {}) },
    library: { ...d.library, ...(b.library || {}), ...(src.library || {}) },
  };
}

function packUniforms(config, rt, targetArr) {
  const out = Array.isArray(targetArr) && targetArr.length >= 64 ? targetArr : new Array(64);
  for (let i = 0; i < 64; i += 1) out[i] = 0;
  const a = config.appearance;
  const isDark = rt.isDark !== false;
  const fallbackBg = isDark ? { r: 0.06, g: 0.06, b: 0.08 } : { r: 0.96, g: 0.96, b: 0.98 };
  const themeBg = parseHexRgb(rt.themeBg, fallbackBg);
  const themeAccent = parseHexRgb(rt.themeAccent, { r: 0.49, g: 0.23, b: 0.93 });
  const primaryRgb = a.shaderColorMode === "custom"
    ? parseHexRgb(a.shaderPrimaryColor, themeAccent)
    : themeAccent;
  const secondaryRgb = a.shaderColorMode === "custom"
    ? parseHexRgb(a.shaderSecondaryColor, themeAccent)
    : themeAccent;
  const tintRgb = parseHexRgb(a.tintColor, themeAccent);
  const scrimRgb = a.scrimColor === "auto" ? themeBg : parseHexRgb(a.scrimColor, themeBg);

  let effectiveOpacity = rt.isSidebar ? clamp(a.sidebarOpacity, 0, 1, 0.28) : clamp(a.opacity, 0, 1, 0.36);
  let yieldApplied = 0;
  if (a.settingsYield && rt.isSettingsRoute) {
    effectiveOpacity *= clamp(a.settingsYieldFactor, 0.1, 1, 0.35);
    yieldApplied = 1;
  }

  const paused =
    Boolean(config.paused) ||
    (config.performance.pauseOnBlur && rt.focused === false) ||
    (config.performance.pauseOnHidden && rt.visible === false) ||
    (config.performance.respectReducedMotion && rt.reducedMotion === true);

  out[0] = config.enabled ? 1 : 0;
  out[1] = rt.isTexture ? 7 : (SHADER_INDEX[config.shaderPreset] ?? 0);
  out[2] = COMPOSITE_INDEX[a.compositeMode] ?? 0;
  out[3] = clamp(effectiveOpacity, 0, 1, 0.36);
  out[4] = clamp(a.blur, 0, 24, 6);
  out[5] = clamp(a.textProtection, 0, 1, 0.72);
  out[6] = clamp(a.scrimOpacity, 0, 0.9, 0.25);
  out[7] = clamp(a.tintStrength, 0, 0.6, 0.08);
  out[8] = clamp(a.brightness, 0.2, 2.0, 1.0);
  out[9] = clamp(a.contrast, 0.4, 2.0, 1.04);
  out[10] = clamp(a.saturation, 0, 2.0, 1.05);
  out[11] = (clamp(a.hueShift, -180, 180, 0) * Math.PI) / 180;
  out[12] = clamp(a.vignette, 0, 1, 0.28);
  out[13] = clamp(a.grain, 0, 0.25, 0.02);
  out[14] = clamp(a.crtScanlines, 0, 1, 0);
  out[15] = FIT_INDEX[a.fit] ?? 0;
  out[16] = clamp(a.zoom, 0.25, 4.0, 1.0);
  out[17] = clamp(a.panX, -1.0, 1.0, 0);
  out[18] = clamp(a.panY, -1.0, 1.0, 0);
  out[19] = clamp(a.shaderSpeed, 0, 3.0, 0.7);
  out[20] = clamp(a.shaderScale, 0.25, 4.0, 1.0);
  out[21] = clamp(rt.crossfade, 0, 1, 1);
  out[22] = rt.hasCrossfadeTex ? 1 : 0;
  out[23] = isDark ? 1 : 0;
  out[24] = themeBg.r;
  out[25] = themeBg.g;
  out[26] = themeBg.b;
  out[27] = paused ? 0 : 1;
  out[28] = primaryRgb.r;
  out[29] = primaryRgb.g;
  out[30] = primaryRgb.b;
  out[31] = rt.texAspect > 0 ? rt.texAspect : 16 / 9;
  out[32] = tintRgb.r;
  out[33] = tintRgb.g;
  out[34] = tintRgb.b;
  out[35] = yieldApplied;
  out[36] = scrimRgb.r;
  out[37] = scrimRgb.g;
  out[38] = scrimRgb.b;
  out[39] = (clamp(a.rotationDeg, -180, 180, 0) * Math.PI) / 180;
  out[40] = a.flipX ? 1 : 0;
  out[41] = a.flipY ? 1 : 0;
  out[42] = clamp(a.aspectScaleX, 0.5, 2.0, 1.0);
  out[43] = clamp(a.aspectScaleY, 0.5, 2.0, 1.0);
  out[44] = MASK_SHAPE_INDEX[a.maskShape] ?? 0;
  out[45] = clamp(a.maskRadius, 0, 0.5, 0.08);
  out[46] = clamp(a.maskSoftness, 0.005, 0.35, 0.04);
  out[47] = clamp(a.maskInset, 0, 0.35, 0);
  out[48] = clamp(a.frameBorderGlow, 0, 1.0, 0);
  out[49] = clamp(a.vignetteRadius, 0.2, 1.2, 0.65);
  out[50] = clamp(a.vignetteSoftness, 0.1, 1.0, 0.55);
  out[51] = clamp(a.temperature, -1.0, 1.0, 0);
  out[52] = clamp(a.gamma, 0.5, 2.0, 1.0);
  out[53] = clamp(a.chromaticAberration, 0, 1.0, 0);
  out[54] = clamp(a.shaderComplexity, 0.25, 2.0, 1.0);
  out[55] = secondaryRgb.r;
  out[56] = secondaryRgb.g;
  out[57] = secondaryRgb.b;
  out[58] = clamp(a.glassSpecular, 0, 0.6, 0);
  out[59] = ANCHOR_INDEX[a.anchor] ?? 0;
  return out;
}

const B64_TABLE = new Int16Array(128);
for (let i = 0; i < 128; i += 1) B64_TABLE[i] = -1;
{
  const alpha = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
  for (let i = 0; i < alpha.length; i += 1) {
    B64_TABLE[alpha.charCodeAt(i)] = i;
  }
}

function decodeBase64Slice(clean, startGroup, endGroup, out, outOffset) {
  let o = outOffset;
  for (let g = startGroup; g < endGroup; g += 1) {
    const i = g * 4;
    const c0 = clean.charCodeAt(i);
    const c1 = clean.charCodeAt(i + 1);
    const c2 = clean.charCodeAt(i + 2);
    const c3 = clean.charCodeAt(i + 3);
    const a = c0 < 128 ? B64_TABLE[c0] : -1;
    const b = c1 < 128 ? B64_TABLE[c1] : -1;
    const c = c2 === 61 ? -2 : (c2 < 128 ? B64_TABLE[c2] : -1);
    const d = c3 === 61 ? -2 : (c3 < 128 ? B64_TABLE[c3] : -1);
    if (a < 0 || b < 0) continue;
    out[o++] = (a << 2) | (b >> 4);
    if (c >= 0) {
      out[o++] = ((b & 15) << 4) | (c >> 2);
      if (d >= 0) {
        out[o++] = ((c & 3) << 6) | d;
      }
    }
  }
  return o;
}

function base64OutputLength(clean) {
  const len = clean.length;
  if (len === 0) return 0;
  let pad = 0;
  if (clean.charCodeAt(len - 1) === 61) pad += 1;
  if (len > 1 && clean.charCodeAt(len - 2) === 61) pad += 1;
  return Math.max(0, Math.floor((len * 3) / 4) - pad);
}

function base64ToBytes(b64) {
  if (!b64 || typeof b64 !== "string") return new Uint8Array(0);
  if (typeof Buffer !== "undefined") {
    return new Uint8Array(Buffer.from(b64, "base64"));
  }
  const clean = b64.indexOf("\n") >= 0 || b64.indexOf("\r") >= 0 || b64.indexOf(" ") >= 0
    ? b64.replace(/\s+/g, "")
    : b64;
  const groups = Math.floor(clean.length / 4);
  if (groups === 0) return new Uint8Array(0);
  const out = new Uint8Array(base64OutputLength(clean));
  const written = decodeBase64Slice(clean, 0, groups, out, 0);
  return written === out.length ? out : out.subarray(0, written);
}

/**
 * Cooperative chunked base64 decoder that yields back to the host event loop
 * every `chunkGroups` (default 1024 = ~3 KB raw) so Desktop's 250ms watchdog
 * never fires on large video frames or fallback images.
 */
async function base64ToBytesAsync(b64, yieldFn, chunkGroups) {
  if (!b64 || typeof b64 !== "string") return new Uint8Array(0);
  if (typeof Buffer !== "undefined") {
    return new Uint8Array(Buffer.from(b64, "base64"));
  }
  const clean = b64.indexOf("\n") >= 0 || b64.indexOf("\r") >= 0 || b64.indexOf(" ") >= 0
    ? b64.replace(/\s+/g, "")
    : b64;
  const groups = Math.floor(clean.length / 4);
  if (groups === 0) return new Uint8Array(0);
  const step = Math.max(128, chunkGroups || 1024);
  const out = new Uint8Array(base64OutputLength(clean));
  let offset = 0;
  for (let g = 0; g < groups; g += step) {
    const end = Math.min(groups, g + step);
    offset = decodeBase64Slice(clean, g, end, out, offset);
    if (end < groups && typeof yieldFn === "function") {
      await yieldFn();
    }
  }
  return offset === out.length ? out : out.subarray(0, offset);
}

module.exports = {
  APP_NAME,
  DISPLAY_NAME,
  PLUGIN_ID,
  DESKTOP_PLUGIN_ID,
  SETTINGS_PAGE_ID,
  TITLEBAR_ITEM_ID,
  TITLEBAR_ANCHOR_KEY,
  PRESET_FORMAT,
  PRESET_EXPORT_FILENAME,
  DEFAULT_EXPORT_PRESET_NAME,
  STEAM_APP_ID,
  BUILT_IN_SHADERS,
  BUILT_IN_PRESETS,
  SHADER_INDEX,
  ANCHOR_INDEX,
  MASK_SHAPE_INDEX,
  defaultConfig,
  mergeConfig,
  packUniforms,
  base64ToBytes,
  base64ToBytesAsync,
};
