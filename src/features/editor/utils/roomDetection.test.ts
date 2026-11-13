import { describe, expect, it } from 'vitest'
import { pointInPolygon } from '@/features/editor/utils/geometry'
import {
  DEFAULT_FLOOR_COLOR,
  detectRooms,
  matchRoomShapes,
  reconcileRooms,
} from '@/features/editor/utils/roomDetection'
import { rectangleWalls, wall } from '@/test/plan'
import type { Room } from '@/types/project'

describe('detectRooms', () => {
  it('finds nothing without closed shapes', () => {
    expect(detectRooms([])).toEqual([])
    expect(
      detectRooms([wall('a', 0, 0, 4, 0), wall('b', 4, 0, 4, 3), wall('c', 4, 3, 0, 3)]),
    ).toEqual([])
  })

  it('detects a rectangle with gross and interior area', () => {
    const [room, ...rest] = detectRooms(rectangleWalls('r', 0, 0, 4, 3, 0.2))
    expect(rest).toHaveLength(0)
    expect(room?.grossArea).toBeCloseTo(12)
    expect(room?.area).toBeCloseTo(3.8 * 2.8)
    expect(room?.wallIds).toEqual(['r-bottom', 'r-left', 'r-right', 'r-top'])
    expect(room && pointInPolygon(room.labelPoint, room.polygon)).toBe(true)
  })

  it('does not depend on wall direction', () => {
    const walls = rectangleWalls('r', 0, 0, 4, 3).map((w) => ({
      ...w,
      x1: w.x2,
      y1: w.y2,
      x2: w.x1,
      y2: w.y1,
    }))
    expect(detectRooms(walls)).toHaveLength(1)
  })

  it('splits a room with an internal wall ending on other walls (T-junctions)', () => {
    const walls = [...rectangleWalls('r', 0, 0, 6, 3, 0.2), wall('mid', 2, 0, 2, 3, 0.1)]
    const rooms = detectRooms(walls)
    expect(rooms).toHaveLength(2)
    const areas = rooms.map((r) => r.grossArea).sort((a, b) => a - b)
    expect(areas[0]).toBeCloseTo(6)
    expect(areas[1]).toBeCloseTo(12)
    // Left room: (2 - 0.1 - 0.05) × (3 - 0.2)
    const left = rooms.find((r) => r.grossArea < 7)
    expect(left?.area).toBeCloseTo(1.85 * 2.8)
    expect(left?.wallIds).toContain('mid')
  })

  it('handles walls that cross each other', () => {
    const walls = [...rectangleWalls('r', 0, 0, 4, 4), wall('h', 0, 2, 4, 2), wall('v', 2, 0, 2, 4)]
    const rooms = detectRooms(walls)
    expect(rooms).toHaveLength(4)
    for (const room of rooms) expect(room.grossArea).toBeCloseTo(4)
  })

  it('ignores dangling walls', () => {
    const walls = [
      ...rectangleWalls('r', 0, 0, 4, 3),
      wall('stub', 4, 1, 6, 1),
      wall('in', 1, 1, 2, 1),
    ]
    const rooms = detectRooms(walls)
    expect(rooms).toHaveLength(1)
    expect(rooms[0]?.grossArea).toBeCloseTo(12)
  })

  it('detects adjacent rooms sharing a wall', () => {
    const walls = [
      wall('top', 0, 0, 8, 0),
      wall('right', 8, 0, 8, 4),
      wall('bottom', 8, 4, 0, 4),
      wall('left', 0, 4, 0, 0),
      wall('shared', 4, 0, 4, 4),
    ]
    expect(detectRooms(walls)).toHaveLength(2)
  })

  it('tolerates endpoints that miss a wall by under a millimetre', () => {
    const walls = [...rectangleWalls('r', 0, 0, 6, 3), wall('mid', 2, 0.0004, 2, 2.9996)]
    expect(detectRooms(walls)).toHaveLength(2)
  })

  it('orders rooms in reading order so new rooms are numbered predictably', () => {
    const walls = []
    for (let i = 0; i <= 2; i += 1) {
      walls.push(wall(`h${i}`, 0, i * 3, 9, i * 3), wall(`v${i}`, i * 4.5, 0, i * 4.5, 6))
    }
    const labels = reconcileRooms([], detectRooms(walls), () => 'id').map((room) => room.label)
    const rooms = detectRooms(walls)
    expect(labels).toEqual(['Room 1', 'Room 2', 'Room 3', 'Room 4'])
    // Room 1 top-left, Room 2 top-right, Room 3 bottom-left.
    expect(rooms[0]?.labelPoint.x).toBeLessThan(rooms[1]?.labelPoint.x ?? 0)
    expect(rooms[0]?.labelPoint.y).toBeCloseTo(rooms[1]?.labelPoint.y ?? 0)
    expect(rooms[2]?.labelPoint.y).toBeGreaterThan(rooms[0]?.labelPoint.y ?? 0)
  })

  it('scales to a 10 × 10 grid of rooms', () => {
    const walls = []
    for (let i = 0; i <= 10; i += 1) {
      walls.push(wall(`h${i}`, 0, i * 3, 30, i * 3), wall(`v${i}`, i * 3, 0, i * 3, 30))
    }
    const started = performance.now()
    const rooms = detectRooms(walls)
    expect(rooms).toHaveLength(100)
    expect(performance.now() - started).toBeLessThan(1000)
  })
})

describe('reconcileRooms', () => {
  const walls = rectangleWalls('r', 0, 0, 4, 3)

  it('creates numbered rooms with default floors', () => {
    let n = 0
    const rooms = reconcileRooms([], detectRooms(walls), () => `room-${++n}`)
    expect(rooms).toEqual([
      {
        id: 'room-1',
        label: 'Room 1',
        wallIds: ['r-bottom', 'r-left', 'r-right', 'r-top'],
        floorTexture: null,
        floorColor: DEFAULT_FLOOR_COLOR,
        area: 10.64,
      },
    ])
  })

  it('keeps names and ids when walls change', () => {
    const previous: Room[] = [
      {
        id: 'kitchen',
        label: 'Kitchen',
        wallIds: ['r-bottom', 'r-left', 'r-right', 'r-top'],
        floorTexture: 'tiles',
        floorColor: '#ffffff',
        area: 10.64,
      },
    ]
    // Split the room: the larger part keeps "Kitchen" (shares 3 of its 5 walls... both share 3).
    const split = detectRooms([...walls, wall('mid', 1, 0, 1, 3)])
    const rooms = reconcileRooms(previous, split, () => 'new')
    expect(rooms).toHaveLength(2)
    expect(rooms.filter((r) => r.label === 'Kitchen')).toHaveLength(1)
    expect(rooms.find((r) => r.label === 'Kitchen')).toMatchObject({
      id: 'kitchen',
      floorTexture: 'tiles',
    })
    expect(rooms.find((r) => r.id === 'new')?.label).toBe('Room 1')
  })

  it('returns the previous array when nothing changed', () => {
    const first = reconcileRooms([], detectRooms(walls), () => 'a')
    expect(reconcileRooms(first, detectRooms(walls), () => 'b')).toBe(first)
  })

  it('drops rooms whose walls are gone', () => {
    const first = reconcileRooms([], detectRooms(walls), () => 'a')
    expect(reconcileRooms(first, detectRooms(walls.slice(0, 3)))).toEqual([])
  })
})

describe('matchRoomShapes', () => {
  it('finds each room’s geometry by its wall IDs', () => {
    const detected = detectRooms(rectangleWalls('r', 0, 0, 4, 3))
    const rooms = reconcileRooms([], detected, () => 'room')
    expect(matchRoomShapes(rooms, detected).get('room')?.grossArea).toBeCloseTo(12)
  })
})
