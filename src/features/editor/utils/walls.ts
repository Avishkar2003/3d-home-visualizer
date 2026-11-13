import {
  add,
  distance,
  normalize,
  pointsEqual,
  scale,
  sub,
  type Point,
} from '@/features/editor/utils/geometry'
import type { Wall } from '@/types/project'

/** Endpoints closer than this (meters) are considered joined. */
export const JOIN_TOLERANCE = 1e-3

export type WallEnd = 'start' | 'end'

export const wallStart = (wall: Wall): Point => ({ x: wall.x1, y: wall.y1 })
export const wallEnd = (wall: Wall): Point => ({ x: wall.x2, y: wall.y2 })
export const wallLength = (wall: Wall): number => distance(wallStart(wall), wallEnd(wall))
export const wallDirection = (wall: Wall): Point => normalize(sub(wallEnd(wall), wallStart(wall)))

/** Left-hand unit normal of the wall direction. */
export function wallNormal(wall: Wall): Point {
  const d = wallDirection(wall)
  return { x: -d.y, y: d.x }
}

export function pointAlongWall(wall: Wall, offset: number): Point {
  return add(wallStart(wall), scale(wallDirection(wall), offset))
}

export function wallEndpoint(wall: Wall, end: WallEnd): Point {
  return end === 'start' ? wallStart(wall) : wallEnd(wall)
}

export function withEndpoint(wall: Wall, end: WallEnd, point: Point): Wall {
  return end === 'start'
    ? { ...wall, x1: point.x, y1: point.y }
    : { ...wall, x2: point.x, y2: point.y }
}

export interface WallJoins {
  start: boolean
  end: boolean
}

/** For each wall, whether each endpoint meets another wall's endpoint (corner joints). */
export function computeWallJoins(walls: readonly Wall[]): Map<string, WallJoins> {
  const joins = new Map<string, WallJoins>()
  for (const wall of walls) {
    const start = wallStart(wall)
    const end = wallEnd(wall)
    let startJoined = false
    let endJoined = false
    for (const other of walls) {
      if (other.id === wall.id) continue
      const a = wallStart(other)
      const b = wallEnd(other)
      if (
        !startJoined &&
        (pointsEqual(start, a, JOIN_TOLERANCE) || pointsEqual(start, b, JOIN_TOLERANCE))
      )
        startJoined = true
      if (
        !endJoined &&
        (pointsEqual(end, a, JOIN_TOLERANCE) || pointsEqual(end, b, JOIN_TOLERANCE))
      )
        endJoined = true
      if (startJoined && endJoined) break
    }
    joins.set(wall.id, { start: startJoined, end: endJoined })
  }
  return joins
}

/**
 * Outline (4 corners) of the part of a wall between `from` and `to` meters
 * along it. Joined ends are extended by half the thickness so corners close.
 */
export function wallSegmentOutline(
  wall: Wall,
  from: number,
  to: number,
  extendStart: boolean,
  extendEnd: boolean,
): Point[] {
  const direction = wallDirection(wall)
  const normal = { x: -direction.y, y: direction.x }
  const half = wall.thickness / 2
  const startOffset = from - (extendStart ? half : 0)
  const endOffset = to + (extendEnd ? half : 0)
  const a = add(wallStart(wall), scale(direction, startOffset))
  const b = add(wallStart(wall), scale(direction, endOffset))
  return [
    add(a, scale(normal, half)),
    add(b, scale(normal, half)),
    sub(b, scale(normal, half)),
    sub(a, scale(normal, half)),
  ]
}

export interface Interval {
  from: number
  to: number
}

/** Solid parts of a wall once its openings (doors/windows) are cut out. */
export function wallPieces(
  wallLengthMeters: number,
  openings: readonly { offset: number; width: number }[],
): Interval[] {
  const cuts = openings
    .map((o) => ({
      from: Math.max(0, o.offset - o.width / 2),
      to: Math.min(wallLengthMeters, o.offset + o.width / 2),
    }))
    .filter((cut) => cut.to > cut.from)
    .sort((a, b) => a.from - b.from)

  const pieces: Interval[] = []
  let cursor = 0
  for (const cut of cuts) {
    if (cut.from > cursor + 1e-6) pieces.push({ from: cursor, to: cut.from })
    cursor = Math.max(cursor, cut.to)
  }
  if (wallLengthMeters > cursor + 1e-6) pieces.push({ from: cursor, to: wallLengthMeters })
  return pieces
}

/**
 * Moves one endpoint of a wall, dragging along every other wall endpoint that
 * was joined to it so corners stay connected.
 */
export function moveJoinedEndpoint(
  walls: readonly Wall[],
  wallId: string,
  end: WallEnd,
  point: Point,
): Wall[] {
  const target = walls.find((w) => w.id === wallId)
  if (!target) return [...walls]
  const original = wallEndpoint(target, end)
  return walls.map((wall) => {
    if (wall.id === wallId) return withEndpoint(wall, end, point)
    let next = wall
    if (pointsEqual(wallStart(wall), original, JOIN_TOLERANCE))
      next = withEndpoint(next, 'start', point)
    if (pointsEqual(wallEnd(wall), original, JOIN_TOLERANCE))
      next = withEndpoint(next, 'end', point)
    return next
  })
}

/**
 * Translates the given walls. Unselected walls that share an endpoint with a
 * moved wall stretch to stay connected.
 */
export function translateWalls(
  walls: readonly Wall[],
  ids: ReadonlySet<string>,
  delta: Point,
): Wall[] {
  if (ids.size === 0 || (delta.x === 0 && delta.y === 0)) return [...walls]
  const movedEndpoints: Point[] = []
  for (const wall of walls) {
    if (ids.has(wall.id)) movedEndpoints.push(wallStart(wall), wallEnd(wall))
  }
  const isMoved = (p: Point) => movedEndpoints.some((m) => pointsEqual(m, p, JOIN_TOLERANCE))

  return walls.map((wall) => {
    if (ids.has(wall.id)) {
      return {
        ...wall,
        x1: wall.x1 + delta.x,
        y1: wall.y1 + delta.y,
        x2: wall.x2 + delta.x,
        y2: wall.y2 + delta.y,
      }
    }
    let next = wall
    if (isMoved(wallStart(wall))) next = withEndpoint(next, 'start', add(wallStart(wall), delta))
    if (isMoved(wallEnd(wall))) next = withEndpoint(next, 'end', add(wallEnd(wall), delta))
    return next
  })
}

/**
 * Rotates the given walls by `degrees` (clockwise on the plan) around
 * `center`. Unselected walls that share an endpoint with a rotated wall
 * stretch to stay connected.
 */
export function rotateWalls(
  walls: readonly Wall[],
  ids: ReadonlySet<string>,
  center: Point,
  degrees: number,
): Wall[] {
  if (ids.size === 0 || degrees % 360 === 0) return [...walls]
  const r = (degrees * Math.PI) / 180
  const cos = Math.cos(r)
  const sin = Math.sin(r)
  const turn = (p: Point): Point => {
    const dx = p.x - center.x
    const dy = p.y - center.y
    return { x: center.x + dx * cos - dy * sin, y: center.y + dx * sin + dy * cos }
  }
  const moved: { from: Point; to: Point }[] = []
  for (const wall of walls) {
    if (!ids.has(wall.id)) continue
    for (const p of [wallStart(wall), wallEnd(wall)]) moved.push({ from: p, to: turn(p) })
  }
  const target = (p: Point) => moved.find((m) => pointsEqual(m.from, p, JOIN_TOLERANCE))?.to

  return walls.map((wall) => {
    if (ids.has(wall.id)) {
      const a = turn(wallStart(wall))
      const b = turn(wallEnd(wall))
      return { ...wall, x1: a.x, y1: a.y, x2: b.x, y2: b.y }
    }
    let next = wall
    const start = target(wallStart(wall))
    const end = target(wallEnd(wall))
    if (start) next = withEndpoint(next, 'start', start)
    if (end) next = withEndpoint(next, 'end', end)
    return next
  })
}
