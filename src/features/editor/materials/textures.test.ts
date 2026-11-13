import { describe, expect, it } from 'vitest'
import {
  getTexture,
  isTextureFor,
  multiplyColors,
  seededRandom,
  shade,
  surfaceColor,
  TEXTURES,
  texturesFor,
} from '@/features/editor/materials/textures'

/** A 2D context stand-in that accepts every drawing call. */
function fakeContext(): { ctx: CanvasRenderingContext2D; calls: () => number } {
  let calls = 0
  const gradient = { addColorStop: () => undefined }
  const target: Record<string, unknown> = {}
  const ctx = new Proxy(target, {
    get(_target, property) {
      if (property in target) return target[property as string]
      return (..._args: unknown[]) => {
        calls += 1
        return property === 'createRadialGradient' || property === 'createLinearGradient'
          ? gradient
          : undefined
      }
    },
    set(_target, property, value: unknown) {
      target[property as string] = value
      return true
    },
  }) as unknown as CanvasRenderingContext2D
  return { ctx, calls: () => calls }
}

describe('texture catalog', () => {
  it('has unique IDs and choices for every surface kind', () => {
    expect(new Set(TEXTURES.map((t) => t.id)).size).toBe(TEXTURES.length)
    expect(texturesFor('floor').length).toBeGreaterThanOrEqual(6)
    expect(texturesFor('wall').length).toBeGreaterThanOrEqual(6)
    expect(texturesFor('furniture').length).toBeGreaterThanOrEqual(4)
  })

  it('validates texture IDs per surface kind', () => {
    expect(isTextureFor('brick', 'wall')).toBe(true)
    expect(isTextureFor('brick', 'floor')).toBe(false)
    expect(isTextureFor('nope', 'wall')).toBe(false)
    expect(getTexture(null)).toBeUndefined()
  })

  it.each(TEXTURES.map((t) => [t.id, t] as const))('%s draws without errors', (_id, texture) => {
    const { ctx, calls } = fakeContext()
    texture.draw(ctx, 64, seededRandom(1))
    expect(calls()).toBeGreaterThan(0)
  })
})

describe('colour helpers', () => {
  it('lightens and darkens', () => {
    expect(shade('#808080', 0.5)).toBe('#c0c0c0')
    expect(shade('#808080', -0.5)).toBe('#404040')
  })

  it('multiplies colours like a tint over a texture', () => {
    expect(multiplyColors('#ff8000', '#ffffff')).toBe('#ff8000')
    expect(multiplyColors('#ff8000', '#808080')).toBe('#804000')
  })

  it('works out how a surface looks', () => {
    expect(surfaceColor('#336699', null)).toBe('#336699')
    // Oak keeps its own colour; tiles take the tint.
    expect(surfaceColor('#336699', 'oak')).toBe(getTexture('oak')?.baseColor)
    expect(surfaceColor('#ffffff', 'tiles')).toBe(getTexture('tiles')?.baseColor)
  })
})

describe('seededRandom', () => {
  it('is deterministic per seed', () => {
    const a = seededRandom(42)
    const b = seededRandom(42)
    const values = [a(), a(), a()]
    expect([b(), b(), b()]).toEqual(values)
    expect(values.every((v) => v >= 0 && v < 1)).toBe(true)
  })
})
