import type { RotationOrder, WallpaperItem, WallpaperSourceKind } from "./schema.js"

export interface RotationOptions {
  order: RotationOrder
  includeTypes?: readonly WallpaperSourceKind[]
  hiddenIds?: readonly string[]
  favoriteIds?: readonly string[]
  favoritesOnly?: boolean
  randomFn?: () => number
}

export function filterEligibleWallpapers(
  items: readonly WallpaperItem[],
  options: Pick<RotationOptions, "includeTypes" | "hiddenIds" | "favoriteIds" | "favoritesOnly">,
): WallpaperItem[] {
  const hidden = new Set(options.hiddenIds ?? [])
  const favorites = new Set(options.favoriteIds ?? [])
  const allowedTypes = options.includeTypes && options.includeTypes.length > 0
    ? new Set(options.includeTypes)
    : null

  return items.filter((item) => {
    if (hidden.has(item.id)) return false
    if (allowedTypes && !allowedTypes.has(item.kind)) return false
    if (options.favoritesOnly && !favorites.has(item.id)) return false
    return true
  })
}

export function pickNextWallpaper(
  items: readonly WallpaperItem[],
  currentId: string,
  options: RotationOptions,
): WallpaperItem | null {
  const eligible = filterEligibleWallpapers(items, options)
  if (eligible.length === 0) return null
  if (eligible.length === 1) return eligible[0]

  if (options.order === "shuffle") {
    const others = eligible.filter((item) => item.id !== currentId)
    const pool = others.length > 0 ? others : eligible
    const rand = (options.randomFn ?? Math.random)()
    const clamped = Math.max(0, Math.min(0.9999999, Number.isFinite(rand) ? rand : 0))
    return pool[Math.floor(clamped * pool.length)]
  }

  const idx = eligible.findIndex((item) => item.id === currentId)
  if (idx === -1) return eligible[0]
  return eligible[(idx + 1) % eligible.length]
}
