import { getCatalogItem } from '@/features/editor/catalog/catalog'
import { toWorld } from '@/features/editor/utils/furniture'
import type { DetectedRoom } from '@/features/editor/utils/roomDetection'
import type { FurnitureItem, Room, Wall } from '@/types/project'

/** Each point light costs shader time on every surface; keep the count bounded. */
export const MAX_POINT_LIGHTS = 12

export const LAMP_COLOR = '#ffcf87'
export const ROOM_LIGHT_COLOR = '#ffd9a8'

export interface PointLightSpec {
  key: string
  kind: 'lamp' | 'room'
  position: [number, number, number]
  intensity: number
  distance: number
}

/** Night lights: every lamp first, then ceiling lights in the largest rooms. */
export function nightLights(
  furniture: readonly FurnitureItem[],
  rooms: readonly Room[],
  roomShapes: ReadonlyMap<string, DetectedRoom>,
  walls: readonly Wall[],
): PointLightSpec[] {
  const lights: PointLightSpec[] = []
  for (const item of furniture) {
    const bulb = getCatalogItem(item.itemId)?.light
    if (!bulb || lights.length >= MAX_POINT_LIGHTS) continue
    const at = toWorld(item, { x: bulb.x * item.scale.x, y: bulb.y * item.scale.y })
    lights.push({
      key: item.id,
      kind: 'lamp',
      position: [at.x, bulb.z * item.scale.z, at.y],
      intensity: 6,
      distance: 7,
    })
  }
  const heights = new Map(walls.map((w) => [w.id, w.height]))
  const ranked = [...rooms].sort((a, b) => b.area - a.area)
  for (const room of ranked) {
    if (lights.length >= MAX_POINT_LIGHTS) break
    const shape = roomShapes.get(room.id)
    if (!shape || room.area < 1) continue
    const height = Math.min(...room.wallIds.map((id) => heights.get(id) ?? 2.7))
    lights.push({
      key: room.id,
      kind: 'room',
      position: [shape.labelPoint.x, Math.max(1.8, height - 0.35), shape.labelPoint.y],
      intensity: 4 + room.area * 0.5,
      distance: Math.max(5, Math.sqrt(room.area) * 3),
    })
  }
  return lights
}
