import { APP_NAME, DISPLAY_NAME } from "./meta.js"
import type { ShaderPresetId, WallpaperSourceKind } from "./schema.js"

const SHADER_PATTERNS: Record<ShaderPresetId, readonly string[]> = {
  aurora: ["·", "≈", "~", "░", "▒", "▓", "▒", "░", "~", "·"],
  nebula: ["·", "°", "∙", "░", "▒", "▓", "█", "▓", "▒", "░"],
  matrix: ["0", "1", "·", ":", "¦", "║", "│", "1", "0", " "],
  silk: ["~", "∼", "≈", "∿", "─", "≈", "∼", "~", "·", " "],
  synthwave: ["═", "─", "≡", "▬", "▒", "░", "·", " ", "─", "═"],
  bokeh: [" ", "·", "○", "◦", "◌", "●", "◦", "○", "·", " "],
  "breathing-mesh": ["·", "+", "·", "┼", "·", "╬", "·", "┼", "·", "+"],
}

export function renderTuiBanner(
  kind: WallpaperSourceKind,
  shaderPreset: ShaderPresetId,
  title: string,
  width = 68,
  height = 5,
): string {
  const safeW = Math.max(36, Math.min(120, Math.floor(width)))
  const safeH = Math.max(3, Math.min(9, Math.floor(height)))
  const pattern = kind === "shader"
    ? (SHADER_PATTERNS[shaderPreset] ?? SHADER_PATTERNS.aurora)
    : SHADER_PATTERNS.silk

  const lines: string[] = []
  const brandLabel = safeW >= 62 ? DISPLAY_NAME : APP_NAME
  const titleBudget = Math.max(8, safeW - brandLabel.length - kind.length - 12)
  const label = ` ${brandLabel}  |  ${title.slice(0, titleBudget)}  |  ${kind.toUpperCase()} `
  const innerW = safeW - 2
  const topBorder = `╭${"─".repeat(innerW)}╮`
  const bottomBorder = `╰${"─".repeat(innerW)}╯`

  lines.push(topBorder)
  const midRow = Math.floor(safeH / 2)
  for (let row = 0; row < safeH; row += 1) {
    if (row === midRow) {
      const trimmed = label.slice(0, innerW)
      const padTotal = Math.max(0, innerW - trimmed.length)
      const padLeft = Math.floor(padTotal / 2)
      const padRight = padTotal - padLeft
      lines.push(`│${" ".repeat(padLeft)}${trimmed}${" ".repeat(padRight)}│`)
    } else {
      let body = ""
      for (let col = 0; col < innerW; col += 1) {
        const wave = Math.sin((col * 0.19) + (row * 1.15)) * 0.5 + 0.5
        const idx = Math.min(pattern.length - 1, Math.floor(wave * pattern.length))
        body += pattern[idx]
      }
      lines.push(`│${body}│`)
    }
  }
  lines.push(bottomBorder)
  return lines.join("\n")
}
