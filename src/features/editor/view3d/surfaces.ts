import { CanvasTexture, RepeatWrapping, SRGBColorSpace, type Texture } from 'three'
import { textureCanvas } from '@/features/editor/materials/textureCanvas'
import { getTexture } from '@/features/editor/materials/textures'

const cache = new Map<string, Texture | null>()

/**
 * The 3D texture for a material ID (cached and shared). Geometry UVs are in
 * meters, so one texture object works for every surface: it repeats once per
 * `tileSize` meters.
 */
export function surfaceTexture(id: string | null): Texture | null {
  if (!id) return null
  if (!cache.has(id)) {
    const definition = getTexture(id)
    const canvas = textureCanvas(id)
    let texture: Texture | null = null
    if (definition && canvas) {
      texture = new CanvasTexture(canvas)
      texture.wrapS = RepeatWrapping
      texture.wrapT = RepeatWrapping
      texture.repeat.set(1 / definition.tileSize, 1 / definition.tileSize)
      texture.colorSpace = SRGBColorSpace
      texture.anisotropy = 8
    }
    cache.set(id, texture)
  }
  return cache.get(id) ?? null
}

export interface SurfaceLook {
  color: string
  map: Texture | null
  roughness: number
}

/** Colour, texture and roughness for a surface with an optional material. */
export function surfaceLook(color: string, textureId: string | null): SurfaceLook {
  const definition = getTexture(textureId)
  const map = definition ? surfaceTexture(definition.id) : null
  if (!definition || !map) return { color, map: null, roughness: 0.85 }
  return {
    color: definition.tintable ? color : '#ffffff',
    map,
    roughness: definition.roughness,
  }
}

/** Blue glow added to selected walls, floors and openings. */
export const SELECTION_EMISSIVE = '#2563eb'
