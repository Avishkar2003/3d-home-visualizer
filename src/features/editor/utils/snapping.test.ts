import { describe, expect, it } from 'vitest'
import { snapPoint, snapToGrid, type SnapOptions } from '@/features/editor/utils/snapping'
import { wall } from '@/test/plan'

const walls = [wall('a', 0, 0, 4, 0), wall('b', 4, 0, 4, 3)]

const base: SnapOptions = {
  gridSize: 0.1,
  snapToGrid: true,
  snapToObjects: true,
  tolerance: 0.2,
}

describe('snapToGrid', () => {
  it('rounds to the nearest grid point', () => {
    const p = snapToGrid({ x: 1.234, y: -0.26 }, 0.1)
    expect(p.x).toBeCloseTo(1.2)
    expect(p.y).toBeCloseTo(-0.3)
  })
})

describe('snapPoint', () => {
  it('prefers wall endpoints', () => {
    expect(snapPoint({ x: 3.9, y: 0.1 }, walls, base)).toEqual({
      point: { x: 4, y: 0 },
      kind: 'endpoint',
      wallId: 'a',
    })
  })

  it('then wall centrelines', () => {
    expect(snapPoint({ x: 2.03, y: 0.15 }, walls, base)).toEqual({
      point: { x: 2.03, y: 0 },
      kind: 'wall',
      wallId: 'a',
    })
  })

  it('then the grid', () => {
    const result = snapPoint({ x: 2.04, y: 1.96 }, walls, base)
    expect(result.kind).toBe('grid')
    expect(result.point.x).toBeCloseTo(2)
    expect(result.point.y).toBeCloseTo(2)
  })

  it('returns the raw point with all snapping off', () => {
    expect(
      snapPoint({ x: 3.9, y: 0.1 }, walls, { ...base, snapToGrid: false, snapToObjects: false }),
    ).toEqual({ point: { x: 3.9, y: 0.1 }, kind: 'none' })
  })

  it('constrains to 15° steps from the anchor with Shift, rounding length to the grid', () => {
    const result = snapPoint({ x: 3.04, y: 0.2 }, walls, {
      ...base,
      anchor: { x: 0, y: 5 },
      constrainAngle: true,
    })
    expect(result.kind).toBe('angle')
    const dx = result.point.x
    const dy = result.point.y - 5
    const angle = (Math.atan2(dy, dx) * 180) / Math.PI
    expect(Math.abs(angle / 15 - Math.round(angle / 15))).toBeLessThan(1e-9)
    expect(Math.hypot(dx, dy) * 10).toBeCloseTo(Math.round(Math.hypot(dx, dy) * 10))
  })

  it('ignores excluded walls', () => {
    const result = snapPoint({ x: 3.9, y: 0.1 }, walls, {
      ...base,
      excludeWallIds: new Set(['a', 'b']),
    })
    expect(result.kind).toBe('grid')
  })
})
