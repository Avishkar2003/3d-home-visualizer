import { describe, expect, it } from 'vitest'
import {
  clampOpeningOffset,
  doorSwing,
  findOpeningPlacement,
  normalizeOpenings,
  openingSegment,
} from '@/features/editor/utils/openings'
import { door, wall, windowOpening } from '@/test/plan'

describe('clampOpeningOffset', () => {
  it('keeps the opening fully on the wall', () => {
    expect(clampOpeningOffset(4, 1, 2)).toBe(2)
    expect(clampOpeningOffset(4, 1, 0.1)).toBe(0.5)
    expect(clampOpeningOffset(4, 1, 3.9)).toBe(3.5)
  })

  it('rejects openings wider than the wall', () => {
    expect(clampOpeningOffset(0.8, 0.9, 0.4)).toBeNull()
  })
})

describe('openingSegment', () => {
  it('returns the opening ends and centre along the wall', () => {
    expect(openingSegment(wall('w', 0, 0, 0, 4), 2, 1)).toEqual({
      a: { x: 0, y: 1.5 },
      b: { x: 0, y: 2.5 },
      center: { x: 0, y: 2 },
    })
  })
})

describe('doorSwing', () => {
  // Wall along +x: its left-hand normal (wallNormal) is +y.
  const w = wall('w', 0, 0, 4, 0)

  it('hinges at the start and opens towards the left-hand normal by default', () => {
    expect(doorSwing(w, door('d', 'w', 2, 1))).toEqual({
      hinge: { x: 1.5, y: 0 },
      latch: { x: 2.5, y: 0 },
      along: { x: 1, y: 0 },
      opensTowards: { x: -0, y: 1 },
    })
  })

  it('flips the hinge and the opening side independently', () => {
    const flipped = doorSwing(w, { ...door('d', 'w', 2, 1), hinge: 'end', side: 'right' })
    expect(flipped.hinge).toEqual({ x: 2.5, y: 0 })
    expect(flipped.latch).toEqual({ x: 1.5, y: 0 })
    expect(flipped.along).toEqual({ x: -1, y: -0 })
    expect(flipped.opensTowards.y).toBe(-1)
  })
})

describe('findOpeningPlacement', () => {
  const walls = [wall('h', 0, 0, 4, 0), wall('v', 0, 0, 0, 4), wall('short', 10, 0, 10.5, 0)]

  it('picks the nearest wall within reach', () => {
    expect(findOpeningPlacement({ x: 2, y: 0.2 }, walls, 0.9, 0.3)).toMatchObject({
      wallId: 'h',
      offset: 2,
    })
    expect(findOpeningPlacement({ x: 0.2, y: 3 }, walls, 0.9, 0.3)).toMatchObject({
      wallId: 'v',
      offset: 3,
    })
  })

  it('clamps near wall ends and rounds to a step', () => {
    expect(findOpeningPlacement({ x: 0.1, y: 0 }, [walls[0] as never], 1, 0.3)?.offset).toBe(0.5)
    expect(findOpeningPlacement({ x: 2.13, y: 0 }, walls, 0.9, 0.3, 0.1)?.offset).toBeCloseTo(2.1)
  })

  it('ignores far-away and too-short walls', () => {
    expect(findOpeningPlacement({ x: 2, y: 2 }, walls, 0.9, 0.3)).toBeNull()
    expect(findOpeningPlacement({ x: 10.2, y: 0 }, walls, 0.9, 0.3)).toBeNull()
  })
})

describe('normalizeOpenings', () => {
  it('returns the same arrays when everything fits', () => {
    const data = { walls: [wall('w', 0, 0, 4, 0)], doors: [door('d', 'w', 2)], windows: [] }
    const result = normalizeOpenings(data)
    expect(result.doors).toBe(data.doors)
    expect(result.windows).toBe(data.windows)
  })

  it('clamps openings that slid off a shortened wall and drops orphans', () => {
    const result = normalizeOpenings({
      walls: [wall('w', 0, 0, 2, 0)],
      doors: [door('fits', 'w', 1.9), door('orphan', 'gone', 1)],
      windows: [windowOpening('too-wide', 'w', 1, 2.5)],
    })
    expect(result.doors).toEqual([{ ...door('fits', 'w', 1.9), offset: 1.55 }])
    expect(result.windows).toEqual([])
  })
})
