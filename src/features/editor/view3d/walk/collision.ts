import {
  add,
  distance,
  normalize,
  projectOntoSegment,
  scale,
  sub,
  type Point,
} from '@/features/editor/utils/geometry'
import { pointAlongWall, wallLength, wallNormal, wallPieces } from '@/features/editor/utils/walls'
import type { ProjectData } from '@/types/project'

/**
 * Walkthrough collisions on the plan: walls are thick segments the camera
 * can't pass through; door openings are gaps. Windows don't count as gaps.
 */

export interface Obstacle {
  a: Point
  b: Point
  /** Half the wall thickness. */
  halfThickness: number
  /** Wall normal, used when the body is exactly on the centreline. */
  normal: Point
}

export function walkObstacles(data: Pick<ProjectData, 'walls' | 'doors'>): Obstacle[] {
  const doorsByWall = new Map<string, { offset: number; width: number }[]>()
  for (const door of data.doors) {
    const list = doorsByWall.get(door.wallId) ?? []
    list.push(door)
    doorsByWall.set(door.wallId, list)
  }
  const obstacles: Obstacle[] = []
  for (const wall of data.walls) {
    const length = wallLength(wall)
    if (length < 1e-6) continue
    for (const piece of wallPieces(length, doorsByWall.get(wall.id) ?? [])) {
      obstacles.push({
        a: pointAlongWall(wall, piece.from),
        b: pointAlongWall(wall, piece.to),
        halfThickness: wall.thickness / 2,
        normal: wallNormal(wall),
      })
    }
  }
  return obstacles
}

/**
 * Moves a round body of `radius` from `position` by `delta`, pushing it out of
 * any wall it would overlap so it slides along walls instead of passing
 * through. Large steps are split so thin walls can't be tunnelled through.
 */
export function moveWithCollisions(
  position: Point,
  delta: Point,
  obstacles: readonly Obstacle[],
  radius: number,
): Point {
  const stepLength = Math.max(0.05, radius / 2)
  const steps = Math.max(1, Math.ceil(Math.hypot(delta.x, delta.y) / stepLength))
  const step = scale(delta, 1 / steps)
  let current = position
  for (let s = 0; s < steps; s += 1) {
    let target = add(current, step)
    for (let iteration = 0; iteration < 3; iteration += 1) {
      let pushed = false
      for (const obstacle of obstacles) {
        const reach = obstacle.halfThickness + radius
        const projection = projectOntoSegment(target, obstacle.a, obstacle.b)
        if (projection.distance >= reach) continue
        const away =
          projection.distance > 1e-9
            ? normalize(sub(target, projection.point))
            : // On the centreline: push back to the side we came from.
              scale(
                obstacle.normal,
                Math.sign(
                  (current.x - projection.point.x) * obstacle.normal.x +
                    (current.y - projection.point.y) * obstacle.normal.y,
                ) || 1,
              )
        target = add(projection.point, scale(away, reach))
        pushed = true
      }
      if (!pushed) break
    }
    current = target
  }
  return current
}

/** Whether a body at `point` overlaps any wall (e.g. a spawn point). */
export function isBlocked(point: Point, obstacles: readonly Obstacle[], radius: number): boolean {
  return obstacles.some(
    (o) => distance(point, projectOntoSegment(point, o.a, o.b).point) < o.halfThickness + radius,
  )
}

/**
 * The direction (unit vector on the plan) with the longest clear view from
 * `point`, out of eight compass directions, so a walkthrough doesn't start
 * facing a wall up close. Rays stop at walls or after `maxDistance` meters.
 */
export function mostOpenDirection(
  point: Point,
  obstacles: readonly Obstacle[],
  maxDistance = 30,
): Point {
  let best = { direction: { x: 0, y: -1 }, distance: -1 }
  for (let i = 0; i < 8; i += 1) {
    const angle = (i * Math.PI) / 4
    const direction = { x: Math.sin(angle), y: -Math.cos(angle) }
    let travelled = 0
    while (travelled < maxDistance) {
      const probe = add(point, scale(direction, travelled + 0.1))
      if (isBlocked(probe, obstacles, 0)) break
      travelled += 0.1
    }
    if (travelled > best.distance + 1e-9) best = { direction, distance: travelled }
  }
  return best.direction
}
