import { furnitureCorners, sizeOf } from '@/features/editor/utils/furniture'
import { boundsOf, type Point, type Rect } from '@/features/editor/utils/geometry'
import { formatLength, parseLength } from '@/features/editor/utils/units'
import { wallEnd, wallStart } from '@/features/editor/utils/walls'
import type { Boundary, Floor, FurnitureItem, PlanData, Unit, Wall } from '@/types/project'

/**
 * The home's outer size ("boundary"): a rectangle on the plan that wall
 * centrelines and furniture footprints must stay inside. Pure helpers.
 */

/** Points this close outside the boundary still count as inside (float noise). */
export const BOUNDARY_EPSILON = 1e-6

export const MIN_HOME_SIZE = 1
export const MAX_HOME_SIZE = 200

/** Parses a typed home dimension ("12", "12.5 m", "40′ 6″"), or says why it can't be used. */
export function parseHomeLength(
  text: string,
  unit: Unit,
): { ok: true; meters: number } | { ok: false; message: string } {
  const meters = parseLength(text, unit)
  if (meters === null) {
    return {
      ok: false,
      message:
        unit === 'm' ? 'Enter sizes such as 12 or 12.5 m' : 'Enter sizes such as 40′ or 40′ 6″',
    }
  }
  if (meters < MIN_HOME_SIZE || meters > MAX_HOME_SIZE) {
    return {
      ok: false,
      message: `Use ${formatLength(MIN_HOME_SIZE, unit)} to ${formatLength(MAX_HOME_SIZE, unit)}`,
    }
  }
  return { ok: true, meters }
}

export function boundaryRect(boundary: Boundary): Rect {
  return {
    minX: boundary.x,
    minY: boundary.y,
    maxX: boundary.x + boundary.width,
    maxY: boundary.y + boundary.depth,
  }
}

export function boundaryCorners(boundary: Boundary): Point[] {
  const r = boundaryRect(boundary)
  return [
    { x: r.minX, y: r.minY },
    { x: r.maxX, y: r.minY },
    { x: r.maxX, y: r.maxY },
    { x: r.minX, y: r.maxY },
  ]
}

export function isInsideBoundary(point: Point, boundary: Boundary): boolean {
  const r = boundaryRect(boundary)
  return (
    point.x >= r.minX - BOUNDARY_EPSILON &&
    point.x <= r.maxX + BOUNDARY_EPSILON &&
    point.y >= r.minY - BOUNDARY_EPSILON &&
    point.y <= r.maxY + BOUNDARY_EPSILON
  )
}

export function clampToBoundary(point: Point, boundary: Boundary): Point {
  const r = boundaryRect(boundary)
  return {
    x: Math.min(r.maxX, Math.max(r.minX, point.x)),
    y: Math.min(r.maxY, Math.max(r.minY, point.y)),
  }
}

/**
 * The boundary's edges as zero-thickness pseudo walls, so the snapping code
 * can snap to its corners and edges like it does to walls.
 */
export function boundaryGuides(boundary: Boundary): Wall[] {
  const corners = boundaryCorners(boundary)
  return corners.map((a, i) => {
    const b = corners[(i + 1) % corners.length] as Point
    return {
      id: `boundary-${String(i)}`,
      x1: a.x,
      y1: a.y,
      x2: b.x,
      y2: b.y,
      thickness: 0,
      height: 0,
      color: '#000000',
      texture: null,
    }
  })
}

/**
 * Limits a move of `points` by `delta` so they all stay inside. On an axis
 * where the points are wider than the boundary they don't move at all.
 */
export function clampDelta(points: readonly Point[], delta: Point, boundary: Boundary): Point {
  if (points.length === 0) return delta
  const b = boundsOf(points)
  const r = boundaryRect(boundary)
  const axis = (value: number, min: number, max: number, lo: number, hi: number) => {
    const low = lo - min
    const high = hi - max
    return low > high ? 0 : Math.min(high, Math.max(low, value))
  }
  return {
    x: axis(delta.x, b.minX, b.maxX, r.minX, r.maxX),
    y: axis(delta.y, b.minY, b.maxY, r.minY, r.maxY),
  }
}

/** Points that must stay inside: wall endpoints and furniture footprint corners. */
export function wallPoints(wall: Wall): Point[] {
  return [wallStart(wall), wallEnd(wall)]
}

export function furniturePoints(item: FurnitureItem): Point[] {
  return furnitureCorners(item, sizeOf(item))
}

/** Everything on the plan that has to fit inside the home, or null if it's empty. */
export function contentBounds(data: Pick<PlanData, 'walls' | 'furniture'>): Rect | null {
  const points = [...data.walls.flatMap(wallPoints), ...data.furniture.flatMap(furniturePoints)]
  return points.length > 0 ? boundsOf(points) : null
}

/** Everything drawn on any of these floors, or null if they're all empty. */
export function floorsContentBounds(
  floors: readonly Pick<Floor, 'walls' | 'furniture'>[],
): Rect | null {
  return contentBounds({
    walls: floors.flatMap((f) => f.walls),
    furniture: floors.flatMap((f) => f.furniture),
  })
}

/** Whether everything on these floors is inside the boundary. */
export function floorsFit(
  floors: readonly Pick<Floor, 'walls' | 'furniture'>[],
  boundary: Boundary,
): boolean {
  return floors.every(
    (floor) =>
      floor.walls.every((w) => wallPoints(w).every((p) => isInsideBoundary(p, boundary))) &&
      floor.furniture.every((f) => furniturePoints(f).every((p) => isInsideBoundary(p, boundary))),
  )
}

export type BoundaryPlacement =
  { ok: true; boundary: Boundary } | { ok: false; needed: { width: number; depth: number } }

/**
 * Where a home of `size` goes. An empty plan keeps the current corner (or
 * starts at the origin); otherwise the home must contain everything already
 * drawn: it keeps its corner when that works and is centred on the plan
 * otherwise.
 */
export function placeBoundary(
  size: { width: number; depth: number },
  current: Boundary | null,
  content: Rect | null,
): BoundaryPlacement {
  const corner = current ? { x: current.x, y: current.y } : { x: 0, y: 0 }
  if (!content) return { ok: true, boundary: { ...corner, ...size } }
  const needed = { width: content.maxX - content.minX, depth: content.maxY - content.minY }
  if (
    needed.width > size.width + BOUNDARY_EPSILON ||
    needed.depth > size.depth + BOUNDARY_EPSILON
  ) {
    return { ok: false, needed }
  }
  const kept = { ...corner, ...size }
  const fits = (b: Boundary) =>
    content.minX >= b.x - BOUNDARY_EPSILON &&
    content.minY >= b.y - BOUNDARY_EPSILON &&
    content.maxX <= b.x + b.width + BOUNDARY_EPSILON &&
    content.maxY <= b.y + b.depth + BOUNDARY_EPSILON
  if (fits(kept)) return { ok: true, boundary: kept }
  return {
    ok: true,
    boundary: {
      x: (content.minX + content.maxX) / 2 - size.width / 2,
      y: (content.minY + content.maxY) / 2 - size.depth / 2,
      ...size,
    },
  }
}

/**
 * Whether a change keeps the plan inside the home. Only walls and furniture
 * that changed (or everything, if the boundary itself changed) are checked,
 * so the check is cheap during drags.
 */
export function staysInside(next: PlanData, previous: PlanData): boolean {
  const boundary = next.boundary
  if (!boundary) return true
  const checkAll = boundary !== previous.boundary
  const inside = (points: Point[]) => points.every((p) => isInsideBoundary(p, boundary))

  if (checkAll || next.walls !== previous.walls) {
    const before = new Map(previous.walls.map((w) => [w.id, w]))
    for (const wall of next.walls) {
      if (!checkAll && before.get(wall.id) === wall) continue
      if (!inside(wallPoints(wall))) return false
    }
  }
  if (checkAll || next.furniture !== previous.furniture) {
    const before = new Map(previous.furniture.map((f) => [f.id, f]))
    for (const item of next.furniture) {
      if (!checkAll && before.get(item.id) === item) continue
      if (!inside(furniturePoints(item))) return false
    }
  }
  return true
}

/** Moves a footprint's centre so the whole footprint is inside (if it fits at all). */
export function fitFootprint(center: Point, corners: readonly Point[], boundary: Boundary): Point {
  const delta = clampDelta(corners, { x: 0, y: 0 }, boundary)
  return { x: center.x + delta.x, y: center.y + delta.y }
}
