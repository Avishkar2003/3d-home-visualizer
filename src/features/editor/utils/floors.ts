import { WALL_DEFAULTS } from '@/features/editor/constants'
import type { Floor } from '@/types/project'

/**
 * Floors are stacked bottom to top. Each storey is as tall as its tallest
 * wall (the usual 2.7 m for an empty floor), so the next floor starts on top
 * of the walls below.
 */
export function storeyHeight(floor: Pick<Floor, 'walls'>): number {
  let height = 0
  for (const wall of floor.walls) height = Math.max(height, wall.height)
  return height > 0 ? height : WALL_DEFAULTS.height
}

/** Height of each floor's floor level above the ground (meters), in floor order. */
export function floorElevations(floors: readonly Pick<Floor, 'walls'>[]): number[] {
  const elevations: number[] = []
  let level = 0
  for (const floor of floors) {
    elevations.push(level)
    level += storeyHeight(floor)
  }
  return elevations
}
