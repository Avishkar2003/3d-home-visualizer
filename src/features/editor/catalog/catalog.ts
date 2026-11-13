import { CATALOG_ITEMS } from '@/features/editor/catalog/items'
import { SLOT_MATERIALS } from '@/features/editor/catalog/slots'
import {
  CATALOG_CATEGORIES,
  type CatalogCategoryId,
  type CatalogItem,
} from '@/features/editor/catalog/types'

export { CATALOG_CATEGORIES, CATALOG_ITEMS }
export type { CatalogCategoryId, CatalogItem }

const ITEMS_BY_ID = new Map(CATALOG_ITEMS.map((item) => [item.id, item]))

export function getCatalogItem(itemId: string): CatalogItem | undefined {
  return ITEMS_BY_ID.get(itemId)
}

/** URL of the item's GLB model (served from public/models). */
export function modelUrl(itemId: string): string {
  return `${import.meta.env.BASE_URL}models/${itemId}.glb`
}

/** Whether the item has parts that take the user's colour/texture. */
export function isTintable(item: CatalogItem): boolean {
  return item.parts.some((part) => part.slot === 'primary')
}

/**
 * Items matching a free-text query (name, category or tags; every word must
 * match) within an optional category, in catalog order.
 */
export function searchCatalog(query: string, category: CatalogCategoryId | null): CatalogItem[] {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean)
  return CATALOG_ITEMS.filter((item) => {
    if (category && item.category !== category) return false
    if (words.length === 0) return true
    const label = CATALOG_CATEGORIES.find((c) => c.id === item.category)?.label ?? ''
    const haystack = [item.name, label, ...item.tags].join(' ').toLowerCase()
    return words.every((word) => haystack.includes(word))
  })
}

export interface PlanSymbolShape {
  kind: 'rect' | 'ellipse'
  /** Centre and size in item-local meters at the catalog size. */
  x: number
  y: number
  w: number
  d: number
  /** Rounded-corner radius (rects). */
  radius: number
  color: string
}

const symbolCache = new Map<string, PlanSymbolShape[]>()

/**
 * Top-down 2D symbol of an item: the footprint of each visible part, lowest
 * first so higher parts (cushions, pillows) are drawn on top.
 */
export function planSymbol(item: CatalogItem, primaryColor: string): PlanSymbolShape[] {
  const key = `${item.id}|${primaryColor}`
  const cached = symbolCache.get(key)
  if (cached) return cached

  const shapes = item.parts
    .filter((part) => part.plan !== false)
    .map((part, index) => ({ part, index, top: part.z + part.h }))
    .sort((a, b) => a.top - b.top || a.index - b.index)
    .map(({ part }): PlanSymbolShape => {
      const grow = part.shape === 'cylinder' && !part.axis ? Math.max(1, part.taper ?? 1) : 1
      return {
        kind: part.shape === 'box' || part.axis ? 'rect' : 'ellipse',
        x: part.x,
        y: part.y,
        w: part.w * grow,
        d: part.d * grow,
        radius: part.radius ?? 0,
        color:
          part.slot === 'primary' ? primaryColor : (part.color ?? SLOT_MATERIALS[part.slot].color),
      }
    })
  symbolCache.set(key, shapes)
  return shapes
}
