import { DOOR_HEIGHT } from '@/features/editor/constants'
import type { Point } from '@/features/editor/utils/geometry'
import {
  computeWallJoins,
  wallLength,
  wallPieces,
  wallSegmentOutline,
} from '@/features/editor/utils/walls'
import type { Door, Wall, WindowOpening } from '@/types/project'

/**
 * A vertical prism: a plan outline extruded from `bottom` to `top` (meters
 * above the floor). Walls become prisms: full-height pieces between openings,
 * plus the wall above doors and above/below windows.
 */
export interface Prism {
  outline: Point[]
  bottom: number
  top: number
}

interface Cut {
  offset: number
  width: number
  /** The opening spans this height range; the wall remains below and above it. */
  bottom: number
  top: number
}

/** Smallest wall part worth building (meters). */
const MIN_PART = 0.005

/** How high a door opening is in a wall of the given height. */
export function doorTop(wallHeight: number): number {
  return Math.min(DOOR_HEIGHT, wallHeight - 0.05)
}

/** Prisms for one wall with its openings cut out. */
export function wallPrisms(
  wall: Wall,
  extendStart: boolean,
  extendEnd: boolean,
  cuts: readonly Cut[],
): Prism[] {
  const length = wallLength(wall)
  if (length < MIN_PART) return []
  const prisms: Prism[] = []
  for (const piece of wallPieces(length, cuts)) {
    prisms.push({
      outline: wallSegmentOutline(
        wall,
        piece.from,
        piece.to,
        extendStart && piece.from === 0,
        extendEnd && Math.abs(piece.to - length) < 1e-9,
      ),
      bottom: 0,
      top: wall.height,
    })
  }
  for (const cut of cuts) {
    const from = Math.max(0, cut.offset - cut.width / 2)
    const to = Math.min(length, cut.offset + cut.width / 2)
    if (to - from < MIN_PART) continue
    const outline = wallSegmentOutline(wall, from, to, false, false)
    const bottom = Math.min(Math.max(cut.bottom, 0), wall.height)
    const top = Math.min(Math.max(cut.top, bottom), wall.height)
    if (bottom > MIN_PART) prisms.push({ outline, bottom: 0, top: bottom })
    if (wall.height - top > MIN_PART) prisms.push({ outline, bottom: top, top: wall.height })
  }
  return prisms
}

/** Prisms for every wall, keyed by wall ID. */
export function planWallPrisms(
  walls: readonly Wall[],
  doors: readonly Door[],
  windows: readonly WindowOpening[],
): Map<string, Prism[]> {
  const joins = computeWallJoins(walls)
  const heights = new Map(walls.map((w) => [w.id, w.height]))
  const cutsByWall = new Map<string, Cut[]>()
  const addCut = (wallId: string, cut: Cut) => {
    const list = cutsByWall.get(wallId) ?? []
    list.push(cut)
    cutsByWall.set(wallId, list)
  }
  for (const door of doors) {
    const height = heights.get(door.wallId)
    if (height === undefined) continue
    addCut(door.wallId, { offset: door.offset, width: door.width, bottom: 0, top: doorTop(height) })
  }
  for (const win of windows) {
    addCut(win.wallId, {
      offset: win.offset,
      width: win.width,
      bottom: win.sillHeight,
      top: win.sillHeight + win.height,
    })
  }
  const result = new Map<string, Prism[]>()
  for (const wall of walls) {
    const join = joins.get(wall.id)
    result.set(
      wall.id,
      wallPrisms(wall, join?.start ?? false, join?.end ?? false, cutsByWall.get(wall.id) ?? []),
    )
  }
  return result
}
