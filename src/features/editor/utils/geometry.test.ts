import { describe, expect, it } from 'vitest'
import {
  angleDegrees,
  boundsOf,
  offsetPolygonInward,
  pointInPolygon,
  polygonArea,
  polygonCentroid,
  polygonLabelPoint,
  polygonSignedArea,
  projectOntoSegment,
  rectFromPoints,
  segmentIntersection,
  segmentIntersectsRect,
  snapAngle,
  type Point,
} from '@/features/editor/utils/geometry'

const square: Point[] = [
  { x: 0, y: 0 },
  { x: 4, y: 0 },
  { x: 4, y: 3 },
  { x: 0, y: 3 },
]

// An L shape whose centroid falls outside it.
const lShape: Point[] = [
  { x: 0, y: 0 },
  { x: 10, y: 0 },
  { x: 10, y: 1 },
  { x: 1, y: 1 },
  { x: 1, y: 10 },
  { x: 0, y: 10 },
]

describe('projectOntoSegment', () => {
  it('projects inside the segment', () => {
    expect(projectOntoSegment({ x: 2, y: 3 }, { x: 0, y: 0 }, { x: 4, y: 0 })).toEqual({
      point: { x: 2, y: 0 },
      t: 0.5,
      distance: 3,
    })
  })

  it('clamps to the endpoints', () => {
    const result = projectOntoSegment({ x: -3, y: 4 }, { x: 0, y: 0 }, { x: 4, y: 0 })
    expect(result.t).toBe(0)
    expect(result.distance).toBe(5)
  })

  it('handles zero-length segments', () => {
    expect(projectOntoSegment({ x: 3, y: 4 }, { x: 0, y: 0 }, { x: 0, y: 0 }).distance).toBe(5)
  })
})

describe('segmentIntersection', () => {
  it('finds crossings with parameters on both segments', () => {
    expect(
      segmentIntersection({ x: 0, y: 0 }, { x: 4, y: 0 }, { x: 1, y: -1 }, { x: 1, y: 3 }),
    ).toEqual({ point: { x: 1, y: 0 }, t: 0.25, u: 0.25 })
  })

  it('counts touching endpoints (T-junctions)', () => {
    expect(
      segmentIntersection({ x: 0, y: 0 }, { x: 4, y: 0 }, { x: 2, y: 0 }, { x: 2, y: 3 })?.u,
    ).toBe(0)
  })

  it('returns null for parallel or separate segments', () => {
    expect(
      segmentIntersection({ x: 0, y: 0 }, { x: 4, y: 0 }, { x: 0, y: 1 }, { x: 4, y: 1 }),
    ).toBeNull()
    expect(
      segmentIntersection({ x: 0, y: 0 }, { x: 1, y: 0 }, { x: 2, y: -1 }, { x: 2, y: 1 }),
    ).toBeNull()
  })
})

describe('polygons', () => {
  it('computes signed and absolute area', () => {
    expect(polygonSignedArea(square)).toBe(12)
    expect(polygonSignedArea([...square].reverse())).toBe(-12)
    expect(polygonArea([...square].reverse())).toBe(12)
  })

  it('computes the centroid', () => {
    expect(polygonCentroid(square)).toEqual({ x: 2, y: 1.5 })
  })

  it('tests point containment', () => {
    expect(pointInPolygon({ x: 1, y: 1 }, square)).toBe(true)
    expect(pointInPolygon({ x: 5, y: 1 }, square)).toBe(false)
    expect(pointInPolygon({ x: 5, y: 5 }, lShape)).toBe(false)
  })

  it('places labels inside even when the centroid is outside', () => {
    const label = polygonLabelPoint(lShape)
    expect(pointInPolygon(label, lShape)).toBe(true)
    expect(polygonLabelPoint(square)).toEqual({ x: 2, y: 1.5 })
  })

  it('offsets edges inwards to get the interior outline', () => {
    const interior = offsetPolygonInward(square, [0.1, 0.1, 0.1, 0.1])
    expect(polygonArea(interior)).toBeCloseTo(3.8 * 2.8)
    // Same result regardless of winding direction.
    expect(
      polygonArea(offsetPolygonInward([...square].reverse(), [0.1, 0.1, 0.1, 0.1])),
    ).toBeCloseTo(3.8 * 2.8)
  })

  it('supports a different offset per edge', () => {
    // Top 0.2, others 0.1 → (4 - 0.2) × (3 - 0.3)
    expect(polygonArea(offsetPolygonInward(square, [0.2, 0.1, 0.1, 0.1]))).toBeCloseTo(3.8 * 2.7)
  })

  it('handles reflex corners', () => {
    // L of arm width 1 offset by 0.1 on every edge.
    const interior = offsetPolygonInward(
      lShape,
      lShape.map(() => 0.1),
    )
    // Horizontal arm 9.8 × 0.8 plus vertical arm 0.8 × 9.0 (below the reflex corner at 0.9).
    expect(polygonArea(interior)).toBeCloseTo(0.8 * 9.8 + 0.8 * 9.0)
  })

  it('treats collinear neighbours (split walls) correctly', () => {
    const withMidpoint: Point[] = [{ x: 0, y: 0 }, { x: 2, y: 0 }, ...square.slice(1)]
    expect(
      polygonArea(
        offsetPolygonInward(
          withMidpoint,
          withMidpoint.map(() => 0.1),
        ),
      ),
    ).toBeCloseTo(3.8 * 2.8)
  })
})

describe('rectangles', () => {
  it('computes bounds and normalised rects', () => {
    expect(boundsOf(square)).toEqual({ minX: 0, minY: 0, maxX: 4, maxY: 3 })
    expect(rectFromPoints({ x: 3, y: 1 }, { x: 1, y: 4 })).toEqual({
      minX: 1,
      minY: 1,
      maxX: 3,
      maxY: 4,
    })
  })

  it('detects segments touching a rect', () => {
    const rect = { minX: 0, minY: 0, maxX: 2, maxY: 2 }
    expect(segmentIntersectsRect({ x: 1, y: 1 }, { x: 5, y: 5 }, rect)).toBe(true) // starts inside
    expect(segmentIntersectsRect({ x: -1, y: 1 }, { x: 3, y: 1 }, rect)).toBe(true) // crosses
    expect(segmentIntersectsRect({ x: 3, y: 0 }, { x: 3, y: 5 }, rect)).toBe(false)
  })
})

describe('angles', () => {
  it('snaps directions to angle steps keeping length', () => {
    const snapped = snapAngle({ x: 0, y: 0 }, { x: 10, y: 1 }, 15)
    expect(snapped.x).toBeCloseTo(Math.hypot(10, 1))
    expect(snapped.y).toBeCloseTo(0)
    const diagonal = snapAngle({ x: 0, y: 0 }, { x: 5, y: 5.4 }, 45)
    expect(diagonal.x).toBeCloseTo(diagonal.y)
  })

  it('measures angles clockwise on screen from +x', () => {
    expect(angleDegrees({ x: 0, y: 0 }, { x: 1, y: 0 })).toBe(0)
    expect(angleDegrees({ x: 0, y: 0 }, { x: 0, y: 1 })).toBe(90)
    expect(angleDegrees({ x: 0, y: 0 }, { x: 0, y: -1 })).toBe(270)
  })
})
