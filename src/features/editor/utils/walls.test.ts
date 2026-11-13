import { describe, expect, it } from 'vitest'
import { polygonArea } from '@/features/editor/utils/geometry'
import {
  computeWallJoins,
  moveJoinedEndpoint,
  rotateWalls,
  translateWalls,
  wallLength,
  wallPieces,
  wallSegmentOutline,
} from '@/features/editor/utils/walls'
import { rectangleWalls, wall } from '@/test/plan'

describe('wall basics', () => {
  it('measures length', () => {
    expect(wallLength(wall('w', 0, 0, 3, 4))).toBe(5)
  })
})

describe('computeWallJoins', () => {
  it('marks endpoints that meet other endpoints', () => {
    const walls = [wall('a', 0, 0, 4, 0), wall('b', 4, 0, 4, 3), wall('c', 10, 10, 12, 10)]
    const joins = computeWallJoins(walls)
    expect(joins.get('a')).toEqual({ start: false, end: true })
    expect(joins.get('b')).toEqual({ start: true, end: false })
    expect(joins.get('c')).toEqual({ start: false, end: false })
  })
})

describe('wallSegmentOutline', () => {
  it('builds a thickness-wide rectangle, extended at joined ends', () => {
    const w = wall('a', 0, 0, 4, 0, 0.2)
    expect(polygonArea(wallSegmentOutline(w, 0, 4, false, false))).toBeCloseTo(4 * 0.2)
    expect(polygonArea(wallSegmentOutline(w, 0, 4, true, true))).toBeCloseTo(4.2 * 0.2)
    expect(polygonArea(wallSegmentOutline(w, 1, 2, false, false))).toBeCloseTo(0.2)
  })
})

describe('wallPieces', () => {
  it('returns the whole wall without openings', () => {
    expect(wallPieces(5, [])).toEqual([{ from: 0, to: 5 }])
  })

  it('cuts openings out, merging overlaps and clipping at the ends', () => {
    expect(
      wallPieces(5, [
        { offset: 1, width: 1 },
        { offset: 1.4, width: 1 },
        { offset: 4.8, width: 1 },
      ]),
    ).toEqual([
      { from: 0, to: 0.5 },
      { from: 1.9, to: 4.3 },
    ])
  })
})

describe('moveJoinedEndpoint', () => {
  it('drags the joined corners of neighbouring walls along', () => {
    const walls = rectangleWalls('r', 0, 0, 4, 3)
    const moved = moveJoinedEndpoint(walls, 'r-top', 'end', { x: 5, y: -1 })
    const right = moved.find((w) => w.id === 'r-right')
    expect(moved.find((w) => w.id === 'r-top')).toMatchObject({ x2: 5, y2: -1 })
    expect(right).toMatchObject({ x1: 5, y1: -1, x2: 4, y2: 3 })
    expect(moved.find((w) => w.id === 'r-left')).toEqual(walls[3])
  })
})

describe('translateWalls', () => {
  it('moves selected walls and stretches connected ones', () => {
    const walls = rectangleWalls('r', 0, 0, 4, 3)
    const moved = translateWalls(walls, new Set(['r-top']), { x: 0, y: -1 })
    expect(moved.find((w) => w.id === 'r-top')).toMatchObject({ y1: -1, y2: -1 })
    expect(moved.find((w) => w.id === 'r-right')).toMatchObject({ y1: -1, y2: 3 })
    expect(moved.find((w) => w.id === 'r-left')).toMatchObject({ y1: 3, y2: -1 })
    expect(moved.find((w) => w.id === 'r-bottom')).toEqual(walls[2])
  })

  it('is a no-op for an empty selection or zero delta', () => {
    const walls = rectangleWalls('r', 0, 0, 4, 3)
    expect(translateWalls(walls, new Set(), { x: 1, y: 1 })).toEqual(walls)
    expect(translateWalls(walls, new Set(['r-top']), { x: 0, y: 0 })).toEqual(walls)
  })
})

describe('rotateWalls', () => {
  it('rotates selected walls around a centre and stretches connected ones', () => {
    const walls = [wall('a', 0, 0, 2, 0), wall('b', 2, 0, 2, 2)]
    const [a, b] = rotateWalls(walls, new Set(['a']), { x: 0, y: 0 }, 90)
    expect(a?.x2).toBeCloseTo(0)
    expect(a?.y2).toBeCloseTo(2)
    // b's start followed a's end; its other end stayed.
    expect(b?.x1).toBeCloseTo(0)
    expect(b?.y1).toBeCloseTo(2)
    expect(b).toMatchObject({ x2: 2, y2: 2 })
  })

  it('returns copies unchanged for a full turn or empty selection', () => {
    const walls = [wall('a', 0, 0, 2, 0)]
    expect(rotateWalls(walls, new Set(), { x: 0, y: 0 }, 45)).toEqual(walls)
    expect(rotateWalls(walls, new Set(['a']), { x: 0, y: 0 }, 360)).toEqual(walls)
  })
})
