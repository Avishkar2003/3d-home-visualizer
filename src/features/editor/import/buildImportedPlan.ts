import { LIMITS } from '@/features/editor/constants'
import type {
  Axis,
  FloorPlanDetection,
  GapCandidate,
  WallSegment,
} from '@/features/editor/import/detectFloorPlan'
import type { Point } from '@/features/editor/utils/geometry'
import type { Door, Underlay, Wall, WindowOpening } from '@/types/project'

/**
 * Turns a floor plan detection (pixels) into plan data (meters), given the
 * real size of the outline. Pure; the store assigns IDs and defaults.
 */

export type ImportedWall = Pick<Wall, 'x1' | 'y1' | 'x2' | 'y2' | 'thickness'>
export type ImportedDoor = Pick<Door, 'offset' | 'width' | 'type' | 'hinge' | 'side'> & {
  /** Index into `walls`. */
  wall: number
}
export type ImportedWindow = Pick<WindowOpening, 'offset' | 'width'> & { wall: number }

export interface ImportedPlan {
  walls: ImportedWall[]
  doors: ImportedDoor[]
  windows: ImportedWindow[]
}

export interface ImportPlacement {
  /** Real size of the detected outline (outer faces of the outer walls), meters. */
  width: number
  depth: number
  /** Where the outline's top-left corner goes on the plan. */
  origin: Point
}

/** Door symbols must match at least this well to count (see `detectFloorPlan`). */
export const DOOR_MATCH = 0.8
/** Gaps with lines across this much of them are windows. */
export const WINDOW_FILL = 0.6
/** Breaks in a wall shorter than this (m) are drawing glitches: the wall continues. */
const MIN_OPENING = 0.3
const MAX_DOOR = 2.6
const MAX_WINDOW = 6
/** Imported positions and sizes are rounded to this (m). */
export const IMPORT_PRECISION = 0.05

export type GapKind = 'join' | 'door' | 'window'

/**
 * What a gap in a wall is, given its real width: a glitch to close, a door,
 * a window, or (null) a real opening that's left open.
 */
export function classifyGap(
  gap: Pick<GapCandidate, 'door' | 'fill'>,
  meters: number,
): GapKind | null {
  if (meters < MIN_OPENING) return 'join'
  if (gap.door >= DOOR_MATCH && meters <= MAX_DOOR) return 'door'
  if (gap.fill >= WINDOW_FILL && meters <= MAX_WINDOW) return 'window'
  return null
}

const roundTo = (value: number, step: number) =>
  Number((Math.round(value / step) * step).toFixed(4))
const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value))

interface MergedWall {
  axis: Axis
  pos: number
  start: number
  end: number
  startFree: boolean
  endFree: boolean
  thickness: number
  gaps: number[]
}

function find(parent: number[], i: number): number {
  let root = i
  while (parent[root] !== root) root = parent[root] ?? root
  parent[i] = root
  return root
}

/**
 * Joins the pieces of each wall across the gaps that are doors, windows or
 * glitches, and extends pieces whose door gap ends at a crossing wall.
 */
function mergeWalls(
  detection: FloorPlanDetection,
  kinds: readonly (GapKind | null)[],
): MergedWall[] {
  const { segments, gaps } = detection
  const parent = segments.map((_, i) => i)
  const extendLow = new Map<number, number>()
  const extendHigh = new Map<number, number>()
  gaps.forEach((gap, i) => {
    if (!kinds[i]) return
    const { low, high } = gap
    if (low.kind === 'segment' && high.kind === 'segment') {
      const a = find(parent, low.index)
      const b = find(parent, high.index)
      if (a !== b) parent[Math.max(a, b)] = Math.min(a, b)
    } else if (low.kind === 'segment') {
      extendHigh.set(low.index, (segments[high.index] as WallSegment).pos)
    } else if (high.kind === 'segment') {
      extendLow.set(high.index, (segments[low.index] as WallSegment).pos)
    }
  })

  const groups = new Map<number, number[]>()
  segments.forEach((_, i) => {
    const root = find(parent, i)
    groups.set(root, [...(groups.get(root) ?? []), i])
  })
  const owner = new Map<number, number>()
  const merged: MergedWall[] = []
  for (const members of groups.values()) {
    const sorted = members.sort(
      (a, b) => (segments[a] as WallSegment).from - (segments[b] as WallSegment).from,
    )
    const firstIndex = sorted[0] as number
    const lastIndex = sorted.at(-1) as number
    const first = segments[firstIndex] as WallSegment
    const last = segments[lastIndex] as WallSegment
    let length = 0
    let weighted = 0
    for (const i of sorted) {
      const s = segments[i] as WallSegment
      length += s.to - s.from
      weighted += s.thickness * (s.to - s.from)
    }
    for (const i of sorted) owner.set(i, merged.length)
    merged.push({
      axis: first.axis,
      pos: first.pos,
      start: extendLow.get(firstIndex) ?? first.start,
      end: extendHigh.get(lastIndex) ?? last.end,
      startFree: !first.startJoined && !extendLow.has(firstIndex),
      endFree: !last.endJoined && !extendHigh.has(lastIndex),
      thickness: weighted / length,
      gaps: [],
    })
  }
  gaps.forEach((gap, i) => {
    const kind = kinds[i]
    if (kind !== 'door' && kind !== 'window') return
    const piece = gap.low.kind === 'segment' ? gap.low.index : gap.high.index
    const wall = owner.get(piece)
    if (wall !== undefined) merged[wall]?.gaps.push(i)
  })
  return merged
}

/**
 * Free wall ends that stop just short of (or just past) a crossing wall are
 * joined to it, so rooms close up.
 */
function joinLooseEnds(walls: MergedWall[], tolerance: number): void {
  for (const wall of walls) {
    for (const which of ['start', 'end'] as const) {
      if (which === 'start' ? !wall.startFree : !wall.endFree) continue
      const at = wall[which]
      let best: { pos: number; distance: number } | null = null
      for (const other of walls) {
        if (other.axis === wall.axis) continue
        if (wall.pos < other.start - tolerance || wall.pos > other.end + tolerance) continue
        const distance = Math.abs(other.pos - at)
        if (
          distance <= other.thickness / 2 + tolerance &&
          distance < (best?.distance ?? Infinity)
        ) {
          best = { pos: other.pos, distance }
        }
      }
      if (best) wall[which] = best.pos
    }
  }
}

export function buildImportedPlan(
  detection: FloorPlanDetection,
  placement: ImportPlacement,
): ImportedPlan {
  const { bounds, gaps } = detection
  const plan: ImportedPlan = { walls: [], doors: [], windows: [] }
  if (!bounds || detection.segments.length === 0) return plan

  const sx = placement.width / (bounds.maxX - bounds.minX)
  const sy = placement.depth / (bounds.maxY - bounds.minY)
  const { origin } = placement
  const toX = (px: number) => origin.x + (px - bounds.minX) * sx
  const toY = (px: number) => origin.y + (px - bounds.minY) * sy
  const along = (axis: Axis, px: number) => (axis === 'h' ? toX(px) : toY(px))
  const across = (axis: Axis, px: number) => (axis === 'h' ? toY(px) : toX(px))
  const alongScale = (axis: Axis) => (axis === 'h' ? sx : sy)
  const acrossScale = (axis: Axis) => (axis === 'h' ? sy : sx)
  // Wall centrelines stay inside the outline (= the home's boundary).
  const limits = (axis: Axis, direction: 'along' | 'across') =>
    (axis === 'h') === (direction === 'along')
      ? { min: origin.x, max: origin.x + placement.width }
      : { min: origin.y, max: origin.y + placement.depth }
  const place = (value: number, range: { min: number; max: number }) =>
    clamp(roundTo(value, IMPORT_PRECISION), range.min, range.max)

  const kinds = gaps.map((gap) => classifyGap(gap, (gap.to - gap.from) * alongScale(gap.axis)))
  const merged = mergeWalls(detection, kinds)
  joinLooseEnds(merged, Math.max(1.5, detection.wallThickness * 0.75))

  for (const wall of merged) {
    const { axis } = wall
    const pos = place(across(axis, wall.pos), limits(axis, 'across'))
    const start = place(along(axis, wall.start), limits(axis, 'along'))
    const end = place(along(axis, wall.end), limits(axis, 'along'))
    const length = end - start
    if (length < LIMITS.wallLength.min) continue

    // Walls within a pixel of the typical thickness get exactly that (anti-aliasing noise).
    const pixels =
      Math.abs(wall.thickness - detection.wallThickness) <= 1
        ? detection.wallThickness
        : wall.thickness
    const thickness = clamp(
      roundTo(pixels * acrossScale(axis), IMPORT_PRECISION),
      LIMITS.wallThickness.min,
      LIMITS.wallThickness.max,
    )
    const index = plan.walls.length
    plan.walls.push(
      axis === 'h'
        ? { x1: start, y1: pos, x2: end, y2: pos, thickness }
        : { x1: pos, y1: start, x2: pos, y2: end, thickness },
    )

    for (const gapIndex of wall.gaps) {
      const gap = gaps[gapIndex] as GapCandidate
      const offset = roundTo(along(axis, (gap.from + gap.to) / 2) - start, 0.01)
      const meters = (gap.to - gap.from) * alongScale(axis)
      if (kinds[gapIndex] === 'door') {
        const width = clamp(
          roundTo(meters, IMPORT_PRECISION),
          LIMITS.doorWidth.min,
          Math.min(LIMITS.doorWidth.max, length),
        )
        // Walls run towards +x/+y, so their left-hand normal points to +y
        // (horizontal walls) or -x (vertical walls); see `wallNormal`.
        const towardsNormal = axis === 'h' ? gap.swing === 1 : gap.swing === -1
        plan.doors.push({
          wall: index,
          offset,
          width,
          type: gap.double || width > 1.8 ? 'double' : 'single',
          hinge: gap.hingeAtFrom ? 'start' : 'end',
          side: towardsNormal ? 'left' : 'right',
        })
      } else {
        const width = clamp(
          roundTo(meters, IMPORT_PRECISION),
          LIMITS.windowWidth.min,
          Math.min(LIMITS.windowWidth.max, length),
        )
        plan.windows.push({ wall: index, offset, width })
      }
    }
  }
  return plan
}

/** Where the whole image goes on the plan, so it lines up with the imported walls. */
export function underlayPlacement(
  detection: Pick<FloorPlanDetection, 'width' | 'height' | 'bounds'>,
  placement: ImportPlacement,
): Pick<Underlay, 'x' | 'y' | 'width' | 'height'> {
  const { bounds, width, height } = detection
  if (!bounds) {
    // No outline: `placement.width` is the width of the whole image.
    const scale = placement.width / width
    return {
      x: placement.origin.x,
      y: placement.origin.y,
      width: placement.width,
      height: height * scale,
    }
  }
  const sx = placement.width / (bounds.maxX - bounds.minX)
  const sy = placement.depth / (bounds.maxY - bounds.minY)
  return {
    x: placement.origin.x - bounds.minX * sx,
    y: placement.origin.y - bounds.minY * sy,
    width: width * sx,
    height: height * sy,
  }
}
