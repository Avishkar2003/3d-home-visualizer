/** 2D vector math for the plan. Units are meters; y grows downwards (screen convention). */

export interface Point {
  x: number
  y: number
}

export interface Rect {
  minX: number
  minY: number
  maxX: number
  maxY: number
}

export const EPSILON = 1e-9

export const add = (a: Point, b: Point): Point => ({ x: a.x + b.x, y: a.y + b.y })
export const sub = (a: Point, b: Point): Point => ({ x: a.x - b.x, y: a.y - b.y })
export const scale = (v: Point, factor: number): Point => ({ x: v.x * factor, y: v.y * factor })
export const dot = (a: Point, b: Point): number => a.x * b.x + a.y * b.y
export const cross = (a: Point, b: Point): number => a.x * b.y - a.y * b.x
export const length = (v: Point): number => Math.hypot(v.x, v.y)
export const distance = (a: Point, b: Point): number => Math.hypot(a.x - b.x, a.y - b.y)

export function normalize(v: Point): Point {
  const len = length(v)
  return len < EPSILON ? { x: 0, y: 0 } : { x: v.x / len, y: v.y / len }
}

export function pointsEqual(a: Point, b: Point, tolerance = 1e-6): boolean {
  return Math.abs(a.x - b.x) <= tolerance && Math.abs(a.y - b.y) <= tolerance
}

export interface Projection {
  /** Closest point on the segment. */
  point: Point
  /** Position along the segment, clamped to [0, 1]. */
  t: number
  distance: number
}

export function projectOntoSegment(p: Point, a: Point, b: Point): Projection {
  const ab = sub(b, a)
  const lengthSquared = dot(ab, ab)
  const t =
    lengthSquared < EPSILON ? 0 : Math.min(1, Math.max(0, dot(sub(p, a), ab) / lengthSquared))
  const point = add(a, scale(ab, t))
  return { point, t, distance: distance(p, point) }
}

export interface SegmentHit {
  point: Point
  /** Position along the first segment (0..1). */
  t: number
  /** Position along the second segment (0..1). */
  u: number
}

/** Intersection of segments ab and cd (touching counts). Parallel segments return null. */
export function segmentIntersection(
  a: Point,
  b: Point,
  c: Point,
  d: Point,
  tolerance = 1e-9,
): SegmentHit | null {
  const r = sub(b, a)
  const s = sub(d, c)
  const denominator = cross(r, s)
  if (Math.abs(denominator) < EPSILON) return null
  const ac = sub(c, a)
  const t = cross(ac, s) / denominator
  const u = cross(ac, r) / denominator
  if (t < -tolerance || t > 1 + tolerance || u < -tolerance || u > 1 + tolerance) return null
  const clampedT = Math.min(1, Math.max(0, t))
  return { point: add(a, scale(r, clampedT)), t: clampedT, u: Math.min(1, Math.max(0, u)) }
}

/** Intersection of two infinite lines given by a point and a direction. */
export function lineIntersection(p: Point, r: Point, q: Point, s: Point): Point | null {
  const denominator = cross(r, s)
  if (Math.abs(denominator) < EPSILON) return null
  const t = cross(sub(q, p), s) / denominator
  return add(p, scale(r, t))
}

/** Shoelace formula. Positive when vertices run counter-clockwise in math (y-up) terms. */
export function polygonSignedArea(points: readonly Point[]): number {
  let sum = 0
  for (let i = 0; i < points.length; i += 1) {
    const a = points[i] as Point
    const b = points[(i + 1) % points.length] as Point
    sum += a.x * b.y - b.x * a.y
  }
  return sum / 2
}

export function polygonArea(points: readonly Point[]): number {
  return Math.abs(polygonSignedArea(points))
}

export function polygonCentroid(points: readonly Point[]): Point {
  const area = polygonSignedArea(points)
  if (Math.abs(area) < EPSILON) {
    const sum = points.reduce((acc, p) => add(acc, p), { x: 0, y: 0 })
    return scale(sum, 1 / Math.max(points.length, 1))
  }
  let cx = 0
  let cy = 0
  for (let i = 0; i < points.length; i += 1) {
    const a = points[i] as Point
    const b = points[(i + 1) % points.length] as Point
    const f = a.x * b.y - b.x * a.y
    cx += (a.x + b.x) * f
    cy += (a.y + b.y) * f
  }
  return { x: cx / (6 * area), y: cy / (6 * area) }
}

/** Ray casting. Points exactly on an edge may go either way. */
export function pointInPolygon(p: Point, polygon: readonly Point[]): boolean {
  let inside = false
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i, i += 1) {
    const a = polygon[i] as Point
    const b = polygon[j] as Point
    const crosses = a.y > p.y !== b.y > p.y
    if (crosses && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x) inside = !inside
  }
  return inside
}

/**
 * A point inside the polygon suitable for a label: the centroid when it lies
 * inside, otherwise the middle of the widest horizontal span through it.
 */
export function polygonLabelPoint(polygon: readonly Point[]): Point {
  const centroid = polygonCentroid(polygon)
  if (pointInPolygon(centroid, polygon)) return centroid

  const xs: number[] = []
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i, i += 1) {
    const a = polygon[i] as Point
    const b = polygon[j] as Point
    if (a.y > centroid.y !== b.y > centroid.y) {
      xs.push(a.x + ((centroid.y - a.y) * (b.x - a.x)) / (b.y - a.y))
    }
  }
  xs.sort((m, n) => m - n)
  let best: Point = centroid
  let bestWidth = -1
  for (let i = 0; i + 1 < xs.length; i += 2) {
    const left = xs[i] as number
    const right = xs[i + 1] as number
    if (right - left > bestWidth) {
      bestWidth = right - left
      best = { x: (left + right) / 2, y: centroid.y }
    }
  }
  return best
}

/**
 * Moves every edge of a simple polygon inwards by its own distance (edge i runs
 * from vertex i to vertex i+1) and returns the mitred result. Used to turn a
 * room's wall-centreline outline into its interior (net floor) outline.
 */
export function offsetPolygonInward(
  points: readonly Point[],
  distances: readonly number[],
): Point[] {
  const count = points.length
  const orientation = polygonSignedArea(points) >= 0 ? 1 : -1
  const lines = points.map((p, i) => {
    const next = points[(i + 1) % count] as Point
    const direction = normalize(sub(next, p))
    const inward =
      orientation > 0 ? { x: -direction.y, y: direction.x } : { x: direction.y, y: -direction.x }
    return { point: add(p, scale(inward, distances[i] ?? 0)), direction }
  })
  return points.map((_, i) => {
    const previous = lines[(i - 1 + count) % count] as (typeof lines)[number]
    const current = lines[i] as (typeof lines)[number]
    return (
      lineIntersection(previous.point, previous.direction, current.point, current.direction) ??
      current.point
    )
  })
}

export function boundsOf(points: readonly Point[]): Rect {
  let minX = Infinity
  let minY = Infinity
  let maxX = -Infinity
  let maxY = -Infinity
  for (const p of points) {
    minX = Math.min(minX, p.x)
    minY = Math.min(minY, p.y)
    maxX = Math.max(maxX, p.x)
    maxY = Math.max(maxY, p.y)
  }
  return { minX, minY, maxX, maxY }
}

export function rectFromPoints(a: Point, b: Point): Rect {
  return {
    minX: Math.min(a.x, b.x),
    minY: Math.min(a.y, b.y),
    maxX: Math.max(a.x, b.x),
    maxY: Math.max(a.y, b.y),
  }
}

export function rectContainsPoint(rect: Rect, p: Point): boolean {
  return p.x >= rect.minX && p.x <= rect.maxX && p.y >= rect.minY && p.y <= rect.maxY
}

/** True when segment ab touches or crosses the rectangle. */
export function segmentIntersectsRect(a: Point, b: Point, rect: Rect): boolean {
  if (rectContainsPoint(rect, a) || rectContainsPoint(rect, b)) return true
  const corners: Point[] = [
    { x: rect.minX, y: rect.minY },
    { x: rect.maxX, y: rect.minY },
    { x: rect.maxX, y: rect.maxY },
    { x: rect.minX, y: rect.maxY },
  ]
  for (let i = 0; i < 4; i += 1) {
    if (segmentIntersection(a, b, corners[i] as Point, corners[(i + 1) % 4] as Point)) return true
  }
  return false
}

/** Constrains `point` so the direction from `anchor` is a multiple of `stepDegrees`. */
export function snapAngle(anchor: Point, point: Point, stepDegrees: number): Point {
  const delta = sub(point, anchor)
  const len = length(delta)
  if (len < EPSILON) return point
  const step = (stepDegrees * Math.PI) / 180
  const angle = Math.round(Math.atan2(delta.y, delta.x) / step) * step
  return { x: anchor.x + Math.cos(angle) * len, y: anchor.y + Math.sin(angle) * len }
}

/** Angle of the vector from a to b in degrees, 0° = +x, measured clockwise on screen. */
export function angleDegrees(a: Point, b: Point): number {
  const degrees = (Math.atan2(b.y - a.y, b.x - a.x) * 180) / Math.PI
  return (degrees + 360) % 360
}
