import { getTexture, seededRandom } from '@/features/editor/materials/textures'

/** Pixel size of the generated texture tiles used in 3D. */
export const TEXTURE_SIZE = 512
const SWATCH_SIZE = 96

const canvases = new Map<string, HTMLCanvasElement | null>()
const swatches = new Map<string, string | null>()

function seedFor(id: string): number {
  let hash = 2166136261
  for (const char of id) hash = Math.imul(hash ^ char.charCodeAt(0), 16777619)
  return hash >>> 0
}

function draw(id: string, size: number): HTMLCanvasElement | null {
  const texture = getTexture(id)
  if (!texture) return null
  const canvas = document.createElement('canvas')
  canvas.width = size
  canvas.height = size
  const ctx = canvas.getContext('2d')
  // No 2D canvas (e.g. some test environments): callers fall back to colours.
  if (!ctx) return null
  texture.draw(ctx, size, seededRandom(seedFor(id)))
  return canvas
}

/** The texture drawn on a canvas (cached), or null when it can't be drawn. */
export function textureCanvas(id: string): HTMLCanvasElement | null {
  if (!canvases.has(id)) canvases.set(id, draw(id, TEXTURE_SIZE))
  return canvases.get(id) ?? null
}

/**
 * A small preview of the texture as a data URL (cached), for swatches. Drawn
 * at swatch size directly, which is much cheaper than the full tile.
 */
export function textureSwatchUrl(id: string): string | null {
  if (!swatches.has(id)) swatches.set(id, draw(id, SWATCH_SIZE)?.toDataURL('image/png') ?? null)
  return swatches.get(id) ?? null
}
