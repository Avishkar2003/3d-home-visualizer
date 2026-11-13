import { describe, expect, it } from 'vitest'
import {
  boundaryGuides,
  clampDelta,
  clampToBoundary,
  contentBounds,
  fitFootprint,
  isInsideBoundary,
  parseHomeLength,
  placeBoundary,
  staysInside,
} from '@/features/editor/utils/boundary'
import { createEmptyProjectData } from '@/lib/projects/factory'
import type { Boundary, FurnitureItem, ProjectData, Wall } from '@/types/project'

const HOME: Boundary = { x: 0, y: 0, width: 10, depth: 8 }

function wall(id: string, x1: number, y1: number, x2: number, y2: number): Wall {
  return { id, x1, y1, x2, y2, thickness: 0.15, height: 2.7, color: '#ffffff', texture: null }
}

function item(id: string, x: number, y: number): FurnitureItem {
  return {
    id,
    itemId: 'armchair',
    x,
    y,
    rotation: 0,
    scale: { x: 1, y: 1, z: 1 },
    color: null,
    texture: null,
  }
}

function plan(patch: Partial<ProjectData>): ProjectData {
  return { ...createEmptyProjectData('m'), ...patch }
}

describe('parseHomeLength', () => {
  it('reads metres and feet', () => {
    expect(parseHomeLength('12.5', 'm')).toEqual({ ok: true, meters: 12.5 })
    const feet = parseHomeLength('40′', 'ft')
    expect(feet.ok && feet.meters).toBeCloseTo(12.192)
  })

  it('explains bad input and sizes out of range', () => {
    expect(parseHomeLength('big', 'm')).toMatchObject({ ok: false })
    expect(parseHomeLength('0.5', 'm')).toEqual({ ok: false, message: 'Use 1.00 m to 200.00 m' })
    expect(parseHomeLength('500', 'm')).toMatchObject({ ok: false })
  })
})

describe('points and moves', () => {
  it('tells inside from outside, allowing for float noise', () => {
    expect(isInsideBoundary({ x: 10, y: 8 }, HOME)).toBe(true)
    expect(isInsideBoundary({ x: 10 + 1e-9, y: 0 }, HOME)).toBe(true)
    expect(isInsideBoundary({ x: 10.01, y: 0 }, HOME)).toBe(false)
    expect(clampToBoundary({ x: -2, y: 9 }, HOME)).toEqual({ x: 0, y: 8 })
  })

  it('limits a move so the points slide along the edge', () => {
    const points = [
      { x: 8, y: 2 },
      { x: 9, y: 3 },
    ]
    expect(clampDelta(points, { x: 5, y: 1 }, HOME)).toEqual({ x: 1, y: 1 })
    expect(clampDelta(points, { x: -20, y: -20 }, HOME)).toEqual({ x: -8, y: -2 })
  })

  it("doesn't move points along an axis where they're wider than the home", () => {
    const wide = [
      { x: -1, y: 2 },
      { x: 11, y: 3 },
    ]
    expect(clampDelta(wide, { x: 3, y: 1 }, HOME)).toEqual({ x: 0, y: 1 })
  })

  it('moves a footprint fully inside', () => {
    const corners = [
      { x: 9.5, y: 1 },
      { x: 10.5, y: 1 },
      { x: 10.5, y: 2 },
      { x: 9.5, y: 2 },
    ]
    expect(fitFootprint({ x: 10, y: 1.5 }, corners, HOME)).toEqual({ x: 9.5, y: 1.5 })
  })

  it('offers the edges as zero-thickness guides for snapping', () => {
    const guides = boundaryGuides(HOME)
    expect(guides).toHaveLength(4)
    expect(guides[1]).toMatchObject({ x1: 10, y1: 0, x2: 10, y2: 8, thickness: 0 })
  })
})

describe('placeBoundary', () => {
  it('starts an empty plan at the origin, or keeps the current corner', () => {
    expect(placeBoundary({ width: 12, depth: 9 }, null, null)).toEqual({
      ok: true,
      boundary: { x: 0, y: 0, width: 12, depth: 9 },
    })
    expect(placeBoundary({ width: 12, depth: 9 }, { ...HOME, x: 3, y: -1 }, null)).toMatchObject({
      boundary: { x: 3, y: -1 },
    })
  })

  it('keeps the corner when the drawing fits, and centres on it otherwise', () => {
    const content = { minX: 1, minY: 1, maxX: 6, maxY: 5 }
    expect(placeBoundary({ width: 10, depth: 8 }, HOME, content)).toMatchObject({
      boundary: { x: 0, y: 0 },
    })
    expect(placeBoundary({ width: 7, depth: 6 }, { ...HOME, x: -5 }, content)).toEqual({
      ok: true,
      boundary: { x: 0, y: 0, width: 7, depth: 6 },
    })
  })

  it('refuses a size smaller than what is drawn', () => {
    expect(
      placeBoundary({ width: 4, depth: 8 }, null, { minX: 0, minY: 0, maxX: 6, maxY: 3 }),
    ).toEqual({ ok: false, needed: { width: 6, depth: 3 } })
  })

  it('measures walls and furniture footprints', () => {
    const bounds = contentBounds(
      plan({ walls: [wall('w', 1, 1, 5, 1)], furniture: [item('f', 3, 4)] }),
    )
    expect(bounds?.minX).toBe(1)
    expect(bounds?.maxY).toBeGreaterThan(4)
    expect(contentBounds(plan({}))).toBeNull()
  })
})

describe('staysInside', () => {
  const before = plan({
    boundary: HOME,
    walls: [wall('a', 1, 1, 5, 1)],
    furniture: [item('f', 3, 3)],
  })

  it('allows anything without a boundary', () => {
    const free = plan({ walls: [wall('a', -50, 0, 50, 0)] })
    expect(staysInside(free, plan({}))).toBe(true)
  })

  it('checks walls and furniture that changed', () => {
    expect(staysInside({ ...before, walls: [wall('a', 1, 1, 9, 1)] }, before)).toBe(true)
    expect(staysInside({ ...before, walls: [wall('a', 1, 1, 12, 1)] }, before)).toBe(false)
    expect(staysInside({ ...before, furniture: [item('f', 9.9, 3)] }, before)).toBe(false)
    const added = { ...before, walls: [...before.walls, wall('b', 0, 0, 0, 9)] }
    expect(staysInside(added, before)).toBe(false)
  })

  it('checks everything when the boundary itself changes', () => {
    expect(staysInside({ ...before, boundary: { ...HOME, width: 4 } }, before)).toBe(false)
    expect(staysInside({ ...before, boundary: { ...HOME, width: 6 } }, before)).toBe(true)
  })
})
