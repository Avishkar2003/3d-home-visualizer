import { furnitureCorners, sizeOf } from '@/features/editor/utils/furniture'
import { boundsOf, type Point } from '@/features/editor/utils/geometry'
import { wallEnd, wallStart } from '@/features/editor/utils/walls'
import type { ProjectData } from '@/types/project'

export interface SceneBounds {
  center: Point
  /** Half the diagonal of the plan, meters (at least a few meters). */
  radius: number
}

const EMPTY: SceneBounds = { center: { x: 0, y: 0 }, radius: 6 }

/** Extent of walls and furniture on the plan, for framing the camera and shadows. */
export function sceneBounds(data: Pick<ProjectData, 'walls' | 'furniture'>): SceneBounds {
  const points = [
    ...data.walls.flatMap((w) => [wallStart(w), wallEnd(w)]),
    ...data.furniture.flatMap((f) => furnitureCorners(f, sizeOf(f))),
  ]
  if (points.length === 0) return EMPTY
  const b = boundsOf(points)
  return {
    center: { x: (b.minX + b.maxX) / 2, y: (b.minY + b.maxY) / 2 },
    radius: Math.max(3, Math.hypot(b.maxX - b.minX, b.maxY - b.minY) / 2),
  }
}
