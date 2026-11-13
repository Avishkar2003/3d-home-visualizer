import { describe, expect, it } from 'vitest'
import {
  furnitureBounds,
  furnitureContainsPoint,
  furnitureCorners,
  furnitureSize,
  normalizeDegrees,
  resizeFromCorner,
  rotatePoint,
  rotationHandlePoint,
  rotationTowards,
  snapFurnitureToWalls,
  snapRotation,
  toLocal,
} from '@/features/editor/utils/furniture'
import { rectangleWalls } from '@/test/plan'

const size = { width: 2, depth: 1, height: 0.8 }
const at = (x: number, y: number, rotation = 0) => ({ x, y, rotation })

function expectPoint(actual: { x: number; y: number }, x: number, y: number) {
  expect(actual.x).toBeCloseTo(x)
  expect(actual.y).toBeCloseTo(y)
}

describe('furnitureSize', () => {
  it('multiplies the catalog size by the scale', () => {
    expect(
      furnitureSize({ scale: { x: 2, y: 0.5, z: 1 } }, { width: 1, depth: 2, height: 3 }),
    ).toEqual({ width: 2, depth: 1, height: 3 })
  })

  it('falls back to a default size for unknown items', () => {
    expect(furnitureSize({ scale: { x: 1, y: 1, z: 1 } }, undefined).width).toBeGreaterThan(0)
  })
})

describe('rotation helpers', () => {
  it('rotates clockwise on the plan (y down)', () => {
    expectPoint(rotatePoint({ x: 1, y: 0 }, { x: 0, y: 0 }, 90), 0, 1)
  })

  it('normalizes angles to [0, 360)', () => {
    expect(normalizeDegrees(-90)).toBe(270)
    expect(normalizeDegrees(720)).toBe(0)
  })

  it('points the back of the item at the pointer', () => {
    expect(rotationTowards({ x: 0, y: 0 }, { x: 0, y: -1 })).toBeCloseTo(0)
    expect(rotationTowards({ x: 0, y: 0 }, { x: 1, y: 0 })).toBeCloseTo(90)
    expect(rotationTowards({ x: 0, y: 0 }, { x: 0, y: 1 })).toBeCloseTo(180)
  })

  it('snaps to steps, or to right angles within the magnet', () => {
    expect(snapRotation(52, 15)).toBe(45)
    expect(snapRotation(88, 0)).toBe(90)
    expect(snapRotation(80, 0)).toBe(80)
  })

  it('places the rotation handle behind the item', () => {
    expectPoint(rotationHandlePoint(at(0, 0, 90), size, 0.5), 1, 0)
  })
})

describe('corners and hit testing', () => {
  it('returns rotated corners back-left first', () => {
    const corners = furnitureCorners(at(0, 0, 90), size)
    expectPoint(corners[0] ?? { x: NaN, y: NaN }, 0.5, -1)
    expect(furnitureBounds(at(0, 0, 90), size)).toEqual({
      minX: expect.closeTo(-0.5) as number,
      minY: expect.closeTo(-1) as number,
      maxX: expect.closeTo(0.5) as number,
      maxY: expect.closeTo(1) as number,
    })
  })

  it('contains points inside the rotated rectangle', () => {
    expect(furnitureContainsPoint(at(0, 0, 90), size, { x: 0.4, y: 0.9 })).toBe(true)
    expect(furnitureContainsPoint(at(0, 0, 90), size, { x: 0.9, y: 0.4 })).toBe(false)
    expect(furnitureContainsPoint(at(0, 0), size, { x: 1.05, y: 0 }, 0.1)).toBe(true)
  })

  it('converts to local coordinates', () => {
    expectPoint(toLocal(at(1, 1, 90), { x: 1, y: 2 }), 1, 0)
  })
})

describe('resizeFromCorner', () => {
  it('keeps the opposite corner fixed', () => {
    // Drag the front-right corner (2) of an unrotated 2 × 1 item from (1, 0.5) to (2, 1).
    expect(resizeFromCorner(at(0, 0), size, 2, { x: 2, y: 1 })).toEqual({
      x: 0.5,
      y: 0.25,
      width: 3,
      depth: 1.5,
    })
  })

  it('works in the rotated frame', () => {
    // Rotated 90°: local front-right (1, 0.5) is at world (-0.5, 1).
    const result = resizeFromCorner(at(0, 0, 90), size, 2, { x: -1, y: 1.5 })
    expect(result.width).toBeCloseTo(2.5)
    expect(result.depth).toBeCloseTo(1.5)
    // Back-left corner (world (0.5, -1)) stays put.
    expectPoint(
      furnitureCorners({ ...at(result.x, result.y, 90) }, { ...result, height: 1 })[0] ?? {
        x: NaN,
        y: NaN,
      },
      0.5,
      -1,
    )
  })

  it('rounds, clamps and keeps the aspect ratio on request', () => {
    expect(
      resizeFromCorner(at(0, 0), size, 2, { x: 1.33, y: 0.5 }, { step: 0.1 }).width,
    ).toBeCloseTo(2.3)
    expect(resizeFromCorner(at(0, 0), size, 2, { x: -3, y: -3 }).width).toBe(0.05)
    const kept = resizeFromCorner(at(0, 0), size, 2, { x: 3, y: 0.5 }, { keepAspect: true })
    expect(kept.width / kept.depth).toBeCloseTo(2)
  })
})

describe('snapFurnitureToWalls', () => {
  // Room 0..6 × 0..4 with 0.2 m walls: inner faces at x = 0.1 / 5.9, y = 0.1 / 3.9.
  const walls = rectangleWalls('r', 0, 0, 6, 4, 0.2)

  it('pulls an item flush against a nearby wall', () => {
    // Back edge at y = 0.65 - 0.5 = 0.15, 5 cm from the top wall's face.
    const result = snapFurnitureToWalls(at(3, 0.65), size, walls, 0.1)
    expect(result.snapped).toBe(true)
    expectPoint(result, 3, 0.6)
  })

  it('snaps into corners against two walls', () => {
    const result = snapFurnitureToWalls(at(1.15, 0.62), size, walls, 0.1)
    expectPoint(result, 1.1, 0.6)
  })

  it('pushes out an item overlapping a wall', () => {
    expectPoint(snapFurnitureToWalls(at(3, 0.55), size, walls, 0.1), 3, 0.6)
  })

  it('respects rotation and ignores walls that are far or not parallel', () => {
    // Rotated 90°: the item is 1 wide and 2 deep, so against the left wall x = 0.1 + 0.5.
    expectPoint(snapFurnitureToWalls(at(0.65, 2, 90), size, walls, 0.1), 0.6, 2)
    expect(snapFurnitureToWalls(at(3, 2), size, walls, 0.1).snapped).toBe(false)
    expect(snapFurnitureToWalls(at(3, 0.65, 30), size, walls, 0.1).snapped).toBe(false)
  })
})
