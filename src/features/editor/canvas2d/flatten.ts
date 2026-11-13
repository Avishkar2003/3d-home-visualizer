import type { Point } from '@/features/editor/utils/geometry'

/** Konva wants polygons as a flat [x1, y1, x2, y2, …] array. */
export function flatten(points: readonly Point[]): number[] {
  const result: number[] = []
  for (const p of points) result.push(p.x, p.y)
  return result
}
