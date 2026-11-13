import type { MaterialSlot } from '@/features/editor/catalog/types'

export interface SlotMaterial {
  color: string
  roughness: number
  metalness: number
  /** < 1 makes the material transparent (glass). */
  opacity: number
  /** Glow colour, switched on at night (lamp shades). */
  emissive: string | null
}

const base = { roughness: 0.8, metalness: 0, opacity: 1, emissive: null }

/** Look of each material slot. `primary` is replaced by the item's colour. */
export const SLOT_MATERIALS: Record<MaterialSlot, SlotMaterial> = {
  primary: { ...base, color: '#9ca3af' },
  wood: { ...base, color: '#a47551', roughness: 0.7 },
  darkWood: { ...base, color: '#5b3a24', roughness: 0.7 },
  metal: { ...base, color: '#71717a', roughness: 0.4, metalness: 0.8 },
  chrome: { ...base, color: '#d4d4d8', roughness: 0.18, metalness: 1 },
  white: { ...base, color: '#f5f5f4', roughness: 0.6 },
  black: { ...base, color: '#262626', roughness: 0.6 },
  ceramic: { ...base, color: '#f8fafc', roughness: 0.2 },
  glass: { ...base, color: '#cfe8f3', roughness: 0.05, opacity: 0.3 },
  mirror: { ...base, color: '#dbeafe', roughness: 0.05, metalness: 1 },
  cushion: { ...base, color: '#f1f5f9', roughness: 0.95 },
  leaf: { ...base, color: '#3f7d3a' },
  soil: { ...base, color: '#3f2d20', roughness: 1 },
  lampshade: { ...base, color: '#f5ead7', roughness: 0.9, emissive: '#ffcf87' },
  counter: { ...base, color: '#3f3f46', roughness: 0.35 },
  screen: { ...base, color: '#111827', roughness: 0.25, metalness: 0.3 },
  book: { ...base, color: '#b91c1c' },
}

/** Name given to a part's material in the GLB, e.g. "wood" or "book#1d4ed8". */
export function materialName(slot: MaterialSlot, color?: string): string {
  return color ? `${slot}${color}` : slot
}

/** Material name that takes the user's colour and texture. */
export const PRIMARY_MATERIAL = 'primary'
/** Material name that glows at night. */
export const GLOW_MATERIAL = 'lampshade'
