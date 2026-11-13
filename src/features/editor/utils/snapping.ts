import {
  add,
  distance,
  length,
  normalize,
  projectOntoSegment,
  scale,
  snapAngle,
  sub,
  type Point,
} from '@/features/editor/utils/geometry'
import { wallEnd, wallStart } from '@/features/editor/utils/walls'
import type { Wall } from '@/types/project'

export type SnapKind = 'endpoint' | 'wall' | 'angle' | 'grid' | 'none'

export interface SnapResult {
  point: Point
  kind: SnapKind
  /** Wall snapped to (endpoint or wall kinds). */
  wallId?: string
}

export interface SnapOptions {
  gridSize: number
  snapToGrid: boolean
  snapToObjects: boolean
  /** Snap radius in meters (convert from screen pixels by dividing by the zoom scale). */
  tolerance: number
  /** Point the user is drawing from, enabling angle constraints. */
  anchor?: Point | null
  /** Constrain the direction from `anchor` to 15° steps (Shift). */
  constrainAngle?: boolean
  /** Walls to ignore (e.g. the wall being dragged). */
  excludeWallIds?: ReadonlySet<string>
}

export const ANGLE_STEP_DEGREES = 15

export function snapToGrid(point: Point, gridSize: number): Point {
  return {
    x: Math.round(point.x / gridSize) * gridSize,
    y: Math.round(point.y / gridSize) * gridSize,
  }
}

/**
 * Resolves the point a click or drag should use, in priority order:
 * angle constraint (Shift) → wall endpoints → wall centrelines → grid.
 */
export function snapPoint(raw: Point, walls: readonly Wall[], options: SnapOptions): SnapResult {
  const { anchor, gridSize, tolerance, excludeWallIds } = options

  if (options.constrainAngle && anchor) {
    const constrained = snapAngle(anchor, raw, ANGLE_STEP_DEGREES)
    if (!options.snapToGrid) return { point: constrained, kind: 'angle' }
    // Round the length along the constrained direction to the grid step.
    const delta = sub(constrained, anchor)
    const len = Math.round(length(delta) / gridSize) * gridSize
    return { point: add(anchor, scale(normalize(delta), len)), kind: 'angle' }
  }

  const candidates = excludeWallIds ? walls.filter((w) => !excludeWallIds.has(w.id)) : walls

  if (options.snapToObjects) {
    // Strictly nearest wins; on ties the first wall found is kept.
    let bestEndpoint: SnapResult | null = null
    let bestDistance = Infinity
    for (const wall of candidates) {
      for (const endpoint of [wallStart(wall), wallEnd(wall)]) {
        const d = distance(raw, endpoint)
        if (d <= tolerance && d < bestDistance) {
          bestDistance = d
          bestEndpoint = { point: endpoint, kind: 'endpoint', wallId: wall.id }
        }
      }
    }
    if (bestEndpoint) return bestEndpoint

    let bestWall: SnapResult | null = null
    bestDistance = Infinity
    for (const wall of candidates) {
      const projection = projectOntoSegment(raw, wallStart(wall), wallEnd(wall))
      if (projection.distance <= tolerance && projection.distance < bestDistance) {
        bestDistance = projection.distance
        bestWall = { point: projection.point, kind: 'wall', wallId: wall.id }
      }
    }
    if (bestWall) return bestWall
  }

  if (options.snapToGrid) return { point: snapToGrid(raw, gridSize), kind: 'grid' }
  return { point: raw, kind: 'none' }
}
