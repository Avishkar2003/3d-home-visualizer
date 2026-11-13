import { describe, expect, it } from 'vitest'
import {
  isBlocked,
  mostOpenDirection,
  moveWithCollisions,
  walkObstacles,
} from '@/features/editor/view3d/walk/collision'
import { door, rectangleWalls } from '@/test/plan'

// Room 0..6 × 0..4, 0.2 m walls, a 1 m door in the bottom wall at x = 3.
const walls = rectangleWalls('r', 0, 0, 6, 4, 0.2)
const obstacles = walkObstacles({ walls, doors: [door('d', 'r-bottom', 3, 1)] })
const RADIUS = 0.25

describe('walkObstacles', () => {
  it('splits walls at door openings (windows are not walkable)', () => {
    expect(obstacles).toHaveLength(5)
    expect(walkObstacles({ walls, doors: [] })).toHaveLength(4)
  })
})

describe('moveWithCollisions', () => {
  it('moves freely inside a room', () => {
    const end = moveWithCollisions({ x: 2, y: 2 }, { x: 1, y: 0.5 }, obstacles, RADIUS)
    expect(end.x).toBeCloseTo(3)
    expect(end.y).toBeCloseTo(2.5)
  })

  it('stops at a wall and slides along it', () => {
    // Walking diagonally into the right wall (inner face at x = 5.9).
    const end = moveWithCollisions({ x: 5, y: 2 }, { x: 2, y: 1 }, obstacles, RADIUS)
    expect(end.x).toBeCloseTo(5.9 - RADIUS, 2)
    expect(end.y).toBeCloseTo(3, 2)
  })

  it('cannot tunnel through a wall in one big step', () => {
    const end = moveWithCollisions({ x: 5, y: 2 }, { x: 3, y: 0 }, obstacles, RADIUS)
    expect(end.x).toBeLessThan(5.9)
  })

  it('walks out through the door opening', () => {
    // Bottom wall at y = 4; the door spans x 2.5 → 3.5.
    const end = moveWithCollisions({ x: 3, y: 3 }, { x: 0, y: 2 }, obstacles, RADIUS)
    expect(end.x).toBeCloseTo(3)
    expect(end.y).toBeCloseTo(5)
  })

  it('reports blocked spawn points', () => {
    expect(isBlocked({ x: 0.1, y: 2 }, obstacles, RADIUS)).toBe(true)
    expect(isBlocked({ x: 3, y: 2 }, obstacles, RADIUS)).toBe(false)
  })
})

describe('mostOpenDirection', () => {
  it('looks along the longest clear line', () => {
    // From x = 1 in the 6 × 4 room the longest straight view is the diagonal
    // towards the far corner… unless the door opening lets it out.
    const closed = walkObstacles({ walls, doors: [] })
    const fromLeft = mostOpenDirection({ x: 1, y: 2 }, closed)
    expect(fromLeft.x).toBeGreaterThan(0.5)
    // Through the door opening (bottom wall at x = 3) the view is unlimited.
    expect(mostOpenDirection({ x: 3, y: 2 }, obstacles)).toEqual({
      x: expect.closeTo(0, 5) as number,
      y: expect.closeTo(1, 5) as number,
    })
  })
})
