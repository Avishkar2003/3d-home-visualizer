import { add, projectOntoSegment, scale, type Point } from '@/features/editor/utils/geometry'
import {
  pointAlongWall,
  wallDirection,
  wallEnd,
  wallLength,
  wallNormal,
  wallStart,
} from '@/features/editor/utils/walls'
import type { Door, DoorHinge, DoorSide, ProjectData, Wall, WindowOpening } from '@/types/project'

/**
 * Doors and windows live on a wall: `offset` is the distance in meters from the
 * wall's start point to the opening's centre.
 */

export interface OpeningPlacement {
  wallId: string
  offset: number
  /** Distance from the pointer to the wall centreline. */
  distance: number
}

/** Keeps an opening fully on its wall. Returns null when the wall is too short. */
export function clampOpeningOffset(
  wallLengthMeters: number,
  width: number,
  offset: number,
): number | null {
  if (width > wallLengthMeters + 1e-9) return null
  const half = width / 2
  return Math.min(wallLengthMeters - half, Math.max(half, offset))
}

export interface OpeningSegment {
  /** Start of the opening (towards the wall start). */
  a: Point
  /** End of the opening (towards the wall end). */
  b: Point
  center: Point
}

export function openingSegment(wall: Wall, offset: number, width: number): OpeningSegment {
  const direction = wallDirection(wall)
  const center = pointAlongWall(wall, offset)
  return {
    a: add(center, scale(direction, -width / 2)),
    b: add(center, scale(direction, width / 2)),
    center,
  }
}

export interface DoorSwing {
  /** Hinge point on the wall centreline. */
  hinge: Point
  /** The other end of the opening. */
  latch: Point
  /** Unit vector from the hinge towards the latch. */
  along: Point
  /** Unit vector pointing to the side of the wall the door opens into. */
  opensTowards: Point
}

/** Where a door is hinged and which way it opens, from its `hinge` and `side` settings. */
export function doorSwing(
  wall: Wall,
  door: { offset: number; width: number; hinge: DoorHinge; side: DoorSide },
): DoorSwing {
  const { a, b } = openingSegment(wall, door.offset, door.width)
  const direction = wallDirection(wall)
  const normal = wallNormal(wall)
  const atStart = door.hinge === 'start'
  return {
    hinge: atStart ? a : b,
    latch: atStart ? b : a,
    along: atStart ? direction : scale(direction, -1),
    opensTowards: door.side === 'left' ? normal : scale(normal, -1),
  }
}

/**
 * Finds where an opening of `width` would go if dropped at `point`: on the
 * nearest wall within `maxDistance` that is long enough. Optionally rounds the
 * offset to `step` meters.
 */
export function findOpeningPlacement(
  point: Point,
  walls: readonly Wall[],
  width: number,
  maxDistance: number,
  step = 0,
): OpeningPlacement | null {
  let best: OpeningPlacement | null = null
  for (const wall of walls) {
    const len = wallLength(wall)
    if (len < width) continue
    const projection = projectOntoSegment(point, wallStart(wall), wallEnd(wall))
    const reach = maxDistance + wall.thickness / 2
    if (projection.distance > reach) continue
    if (best && projection.distance >= best.distance) continue
    let offset = projection.t * len
    if (step > 0) offset = Math.round(offset / step) * step
    const clamped = clampOpeningOffset(len, width, offset)
    if (clamped === null) continue
    best = { wallId: wall.id, offset: clamped, distance: projection.distance }
  }
  return best
}

/**
 * Drops openings whose wall is gone or now too short, and keeps the rest fully
 * on their walls. Returns the same arrays when nothing changed.
 */
export function normalizeOpenings(data: Pick<ProjectData, 'walls' | 'doors' | 'windows'>): {
  doors: Door[]
  windows: WindowOpening[]
} {
  const lengths = new Map(data.walls.map((wall) => [wall.id, wallLength(wall)]))

  function fix<T extends { wallId: string; offset: number; width: number }>(items: T[]): T[] {
    let changed = false
    const result: T[] = []
    for (const item of items) {
      const len = lengths.get(item.wallId)
      const offset = len === undefined ? null : clampOpeningOffset(len, item.width, item.offset)
      if (offset === null) {
        changed = true
        continue
      }
      if (Math.abs(offset - item.offset) > 1e-9) {
        changed = true
        result.push({ ...item, offset })
      } else {
        result.push(item)
      }
    }
    return changed ? result : items
  }

  return { doors: fix(data.doors), windows: fix(data.windows) }
}
