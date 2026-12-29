// Single source of truth for WallpaperEngineForOpenCode identifiers and branding constants.
// Pure module (no Node builtins) so it stays safe to import from schema, TUI, and server layers.

export const APP_NAME = "WallpaperEngineForOpenCode"
export const DISPLAY_NAME = "Wallpaper Engine For OpenCode"

// Lowercase kebab-case ID required by npm package names and OpenCode Desktop plugin.toml (^[a-z0-9-]+$).
export const PLUGIN_ID = "wallpaper-engine-for-opencode"
export const DESKTOP_PLUGIN_ID = "wallpaper-engine-for-opencode"
export const SETTINGS_PAGE_ID = "wallpaper-engine"
export const TITLEBAR_ITEM_ID = "wallpaper"

export const COMMAND_NAME = "wallpaper-engine"
export const COMMAND_PREFIX = "wallpaper"

export const DATA_DIR_NAME = APP_NAME
export const PRESET_FORMAT = "wallpaper-engine-for-opencode-preset"
export const PRESET_EXPORT_FILENAME = "wallpaper-engine-for-opencode-preset.json"
export const DEFAULT_PRESET_ID = "obsidian-glass"
export const DEFAULT_PRESET_NAME = "Obsidian Glass"
export const DEFAULT_EXPORT_PRESET_NAME = `${DISPLAY_NAME} Preset`

export const STEAM_APP_ID = "431960"
