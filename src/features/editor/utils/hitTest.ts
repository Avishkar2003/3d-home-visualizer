import {
  distance,
  pointInPolygon,
  projectOntoSegment,
  rectContainsPoint,
  segmentIntersectsRect,
  type Point,
  type Rect,
} from '@/features/editor/utils/geometry'
import {
  furnitureContainsPoint,
  furnitureCorners,
  furnitureDrawOrder,
  rotationHandlePoint,
  sizeOf,
  type Corner,
} from '@/features/editor/utils/furniture'
import { openingSegment } from '@/features/editor/utils/openings'
import type { DetectedRoom } from '@/features/editor/utils/roomDetection'
import { wallEnd, wallStart, type WallEnd } from '@/features/editor/utils/walls'
import type { ProjectData, Wall } from '@/types/project'

export type HitTarget =
  | { kind: 'endpoint'; wallId: string; end: WallEnd }
  | { kind: 'resize'; id: string; corner: Corner }
  | { kind: 'rotate'; id: string }
  | { kind: 'furniture'; id: string }
  | { kind: 'door'; id: string }
  | { kind: 'window'; id: string }
  | { kind: 'wall'; id: string }
  | { kind: 'room'; id: string }

export interface HitTestInput {
  data: ProjectData
  roomShapes: ReadonlyMap<string, DetectedRoom>
  point: Point
  /** Extra pick radius in meters (screen pixels ÷ zoom scale). */
  tolerance: number
  /** Wall whose endpoint handles are shown (single selection). */
  handleWallId?: string | null
  /** Handle radius in meters. */
  handleRadius?: number
  /** Furniture item whose resize/rotate handles are shown (single selection). */
  handleFurnitureId?: string | null
  /** Distance of the rotate handle behind the item, meters. */
  rotateHandleOffset?: number
}

/**
 * What is under the pointer, most specific first: handles → doors/windows →
 * furniture (top-most first) → walls → rooms.
 */
export function hitTest({
  data,
  roomShapes,
  point,
  tolerance,
  handleWallId,
  handleRadius = tolerance,
  handleFurnitureId,
  rotateHandleOffset = 0,
}: HitTestInput): HitTarget | null {
  const wallsById = new Map(data.walls.map((wall) => [wall.id, wall]))

  if (handleWallId) {
    const wall = wallsById.get(handleWallId)
    if (wall) {
      if (distance(point, wallStart(wall)) <= handleRadius)
        return { kind: 'endpoint', wallId: wall.id, end: 'start' }
      if (distance(point, wallEnd(wall)) <= handleRadius)
        return { kind: 'endpoint', wallId: wall.id, end: 'end' }
    }
  }

  if (handleFurnitureId) {
    const item = data.furniture.find((f) => f.id === handleFurnitureId)
    if (item) {
      const size = sizeOf(item)
      if (distance(point, rotationHandlePoint(item, size, rotateHandleOffset)) <= handleRadius)
        return { kind: 'rotate', id: item.id }
      const corner = furnitureCorners(item, size).findIndex(
        (c) => distance(point, c) <= handleRadius,
      )
      if (corner >= 0) return { kind: 'resize', id: item.id, corner: corner as Corner }
    }
  }

  const openingHit = (wall: Wall | undefined, offset: number, width: number) => {
    if (!wall) return Infinity
    const { a, b } = openingSegment(wall, offset, width)
    const d = projectOntoSegment(point, a, b).distance
    return d <= wall.thickness / 2 + tolerance ? d : Infinity
  }

  let best: { target: HitTarget; distance: number } | null = null
  for (const door of data.doors) {
    const d = openingHit(wallsById.get(door.wallId), door.offset, door.width)
    if (d < (best?.distance ?? Infinity))
      best = { target: { kind: 'door', id: door.id }, distance: d }
  }
  for (const win of data.windows) {
    const d = openingHit(wallsById.get(win.wallId), win.offset, win.width)
    if (d < (best?.distance ?? Infinity))
      best = { target: { kind: 'window', id: win.id }, distance: d }
  }
  if (best) return best.target

  const ordered = furnitureDrawOrder(data.furniture)
  for (let i = ordered.length - 1; i >= 0; i -= 1) {
    const item = ordered[i]
    if (item && furnitureContainsPoint(item, sizeOf(item), point, tolerance / 2))
      return { kind: 'furniture', id: item.id }
  }

  for (const wall of data.walls) {
    const d = projectOntoSegment(point, wallStart(wall), wallEnd(wall)).distance
    if (d <= wall.thickness / 2 + tolerance && d < (best?.distance ?? Infinity)) {
      best = { target: { kind: 'wall', id: wall.id }, distance: d }
    }
  }
  if (best) return best.target

  // Innermost room wins when rooms are nested.
  let room: { id: string; area: number } | null = null
  for (const [id, shape] of roomShapes) {
    if (pointInPolygon(point, shape.polygon) && shape.grossArea < (room?.area ?? Infinity)) {
      room = { id, area: shape.grossArea }
    }
  }
  return room ? { kind: 'room', id: room.id } : null
}

/** IDs of walls touching the rectangle and doors/windows/furniture whose centre lies in it. */
export function idsInRect(rect: Rect, data: ProjectData): string[] {
  const ids: string[] = []
  const wallsById = new Map(data.walls.map((wall) => [wall.id, wall]))
  for (const wall of data.walls) {
    if (segmentIntersectsRect(wallStart(wall), wallEnd(wall), rect)) ids.push(wall.id)
  }
  for (const opening of [...data.doors, ...data.windows]) {
    const wall = wallsById.get(opening.wallId)
    if (
      wall &&
      rectContainsPoint(rect, openingSegment(wall, opening.offset, opening.width).center)
    ) {
      ids.push(opening.id)
    }
  }
  for (const item of data.furniture) {
    if (rectContainsPoint(rect, item)) ids.push(item.id)
  }
  return ids
}
