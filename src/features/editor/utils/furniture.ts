import { getCatalogItem } from '@/features/editor/catalog/catalog'
import type { CatalogItem } from '@/features/editor/catalog/types'
import {
  add,
  boundsOf,
  cross,
  dot,
  scale,
  sub,
  type Point,
  type Rect,
} from '@/features/editor/utils/geometry'
import { wallDirection, wallLength, wallStart } from '@/features/editor/utils/walls'
import type { FurnitureItem, Wall } from '@/types/project'

/**
 * Furniture geometry. An item is a rectangle centred on (x, y), rotated by
 * `rotation` degrees clockwise on the plan; its size is the catalog size times
 * `scale`. Local axes: +x right, +y towards the item's front.
 */

export interface FurnitureSize {
  width: number
  depth: number
  height: number
}

/** Size used when an item's catalog entry is missing (e.g. removed from the catalog). */
export const FALLBACK_SIZE: FurnitureSize = { width: 0.6, depth: 0.6, height: 0.6 }

export const MIN_FURNITURE_SIZE = 0.05
export const MAX_FURNITURE_SIZE = 20

type Placement = Pick<FurnitureItem, 'x' | 'y' | 'rotation'>

export function furnitureSize(
  item: Pick<FurnitureItem, 'scale'>,
  catalog: Pick<CatalogItem, 'width' | 'depth' | 'height'> | undefined,
): FurnitureSize {
  const base = catalog ?? FALLBACK_SIZE
  return {
    width: base.width * item.scale.x,
    depth: base.depth * item.scale.y,
    height: base.height * item.scale.z,
  }
}

/** Current size of a placed item (catalog size × scale). */
export function sizeOf(item: Pick<FurnitureItem, 'itemId' | 'scale'>): FurnitureSize {
  return furnitureSize(item, getCatalogItem(item.itemId))
}

/** Drawing (and picking) order: rugs first, then the rest in plan order. */
export function furnitureDrawOrder<T extends Pick<FurnitureItem, 'itemId'>>(
  items: readonly T[],
): T[] {
  const flat: T[] = []
  const rest: T[] = []
  for (const item of items) (getCatalogItem(item.itemId)?.flat ? flat : rest).push(item)
  return flat.length === 0 ? [...items] : [...flat, ...rest]
}

const RADIANS = Math.PI / 180

/** Rotates a vector clockwise on the plan (y down) by `degrees`. */
export function rotateVector(v: Point, degrees: number): Point {
  const r = degrees * RADIANS
  const cos = Math.cos(r)
  const sin = Math.sin(r)
  return { x: v.x * cos - v.y * sin, y: v.x * sin + v.y * cos }
}

export function rotatePoint(point: Point, center: Point, degrees: number): Point {
  return add(center, rotateVector(sub(point, center), degrees))
}

/** Angle in [0, 360). */
export function normalizeDegrees(degrees: number): number {
  const result = degrees % 360
  return result < 0 ? result + 360 : result + 0
}

export function toLocal(item: Placement, point: Point): Point {
  return rotateVector(sub(point, item), -item.rotation)
}

export function toWorld(item: Placement, local: Point): Point {
  return add({ x: item.x, y: item.y }, rotateVector(local, item.rotation))
}

/** Signs of the corners in local space: back-left, back-right, front-right, front-left. */
export const CORNER_SIGNS: readonly Point[] = [
  { x: -1, y: -1 },
  { x: 1, y: -1 },
  { x: 1, y: 1 },
  { x: -1, y: 1 },
]

export type Corner = 0 | 1 | 2 | 3

export function furnitureCorners(item: Placement, size: FurnitureSize): Point[] {
  return CORNER_SIGNS.map((s) =>
    toWorld(item, { x: (s.x * size.width) / 2, y: (s.y * size.depth) / 2 }),
  )
}

export function furnitureBounds(item: Placement, size: FurnitureSize): Rect {
  return boundsOf(furnitureCorners(item, size))
}

export function furnitureContainsPoint(
  item: Placement,
  size: FurnitureSize,
  point: Point,
  tolerance = 0,
): boolean {
  const local = toLocal(item, point)
  return (
    Math.abs(local.x) <= size.width / 2 + tolerance &&
    Math.abs(local.y) <= size.depth / 2 + tolerance
  )
}

/** Where the rotation handle sits: `offset` meters behind the item's back edge. */
export function rotationHandlePoint(item: Placement, size: FurnitureSize, offset: number): Point {
  return toWorld(item, { x: 0, y: -size.depth / 2 - offset })
}

/** Rotation that points the item's back (local −y) from its centre towards `pointer`. */
export function rotationTowards(center: Point, pointer: Point): number {
  const v = sub(pointer, center)
  return normalizeDegrees(Math.atan2(v.x, -v.y) / RADIANS)
}

/**
 * Rounds to `step` degrees (if > 0); otherwise only snaps to the nearest right
 * angle when within `magnet` degrees of it.
 */
export function snapRotation(degrees: number, step: number, magnet = 3): number {
  if (step > 0) return normalizeDegrees(Math.round(degrees / step) * step)
  const right = Math.round(degrees / 90) * 90
  return normalizeDegrees(Math.abs(degrees - right) <= magnet ? right : degrees)
}

export interface ResizeResult {
  x: number
  y: number
  width: number
  depth: number
}

export interface ResizeOptions {
  /** Round sizes to this step (meters); 0 = no rounding. */
  step?: number
  keepAspect?: boolean
  min?: number
  max?: number
}

/**
 * Resizes by dragging one corner to `pointer` while the opposite corner stays
 * put. Works in the item's rotated frame.
 */
export function resizeFromCorner(
  item: Placement,
  size: FurnitureSize,
  corner: Corner,
  pointer: Point,
  {
    step = 0,
    keepAspect = false,
    min = MIN_FURNITURE_SIZE,
    max = MAX_FURNITURE_SIZE,
  }: ResizeOptions = {},
): ResizeResult {
  const sign = CORNER_SIGNS[corner] as Point
  const anchor = toWorld(item, {
    x: (-sign.x * size.width) / 2,
    y: (-sign.y * size.depth) / 2,
  })
  const v = rotateVector(sub(pointer, anchor), -item.rotation)
  const round = (value: number) => (step > 0 ? Math.round(value / step) * step : value)
  const clampSize = (value: number) => Math.min(max, Math.max(min, value))
  let width = clampSize(round(v.x * sign.x))
  let depth = clampSize(round(v.y * sign.y))
  if (keepAspect) {
    const factor = Math.max(width / size.width, depth / size.depth)
    width = clampSize(size.width * factor)
    depth = clampSize(size.depth * factor)
  }
  const center = add(
    anchor,
    rotateVector({ x: (sign.x * width) / 2, y: (sign.y * depth) / 2 }, item.rotation),
  )
  return { x: center.x, y: center.y, width, depth }
}

/** Cosine of the largest angle (≈2°) at which an item edge counts as parallel to a wall. */
const PARALLEL_COS = Math.cos(2 * RADIANS)

interface WallSnap {
  /** Unit normal of the wall the shift is along. */
  normal: Point
  shift: number
}

/**
 * Pulls an item flush against nearby walls: for each wall parallel to one of
 * its edges whose face is within `tolerance`, moves the item so that edge
 * touches the face. Snaps against up to two perpendicular walls (corners).
 */
export function snapFurnitureToWalls(
  item: Placement,
  size: FurnitureSize,
  walls: readonly Wall[],
  tolerance: number,
): { x: number; y: number; snapped: boolean } {
  const center = { x: item.x, y: item.y }
  const axisX = rotateVector({ x: 1, y: 0 }, item.rotation)
  const candidates: WallSnap[] = []

  for (const wall of walls) {
    const len = wallLength(wall)
    if (len < 1e-6) continue
    const u = wallDirection(wall)
    const m = { x: -u.y, y: u.x }
    // Half the item's extent across the wall, if an edge is parallel to it.
    const alignX = Math.abs(dot(axisX, m))
    let halfAcross: number
    let halfAlong: number
    if (alignX >= PARALLEL_COS) {
      halfAcross = size.width / 2
      halfAlong = size.depth / 2
    } else if (alignX <= Math.sqrt(1 - PARALLEL_COS * PARALLEL_COS)) {
      halfAcross = size.depth / 2
      halfAlong = size.width / 2
    } else {
      continue
    }
    const offset = sub(center, wallStart(wall))
    const along = dot(offset, u)
    // The item must sit beside the wall, not past its ends.
    if (along < -halfAlong || along > len + halfAlong) continue
    const signed = dot(offset, m)
    const side = Math.sign(signed) || 1
    const gap = Math.abs(signed) - wall.thickness / 2 - halfAcross
    if (Math.abs(gap) > tolerance) continue
    candidates.push({ normal: scale(m, side), shift: -gap })
  }

  candidates.sort((a, b) => Math.abs(a.shift) - Math.abs(b.shift))
  const first = candidates[0]
  if (!first) return { x: item.x, y: item.y, snapped: false }
  let moved = add(center, scale(first.normal, first.shift))
  const second = candidates.find((c) => Math.abs(cross(c.normal, first.normal)) > PARALLEL_COS)
  if (second) moved = add(moved, scale(second.normal, second.shift))
  return { x: moved.x, y: moved.y, snapped: true }
}
