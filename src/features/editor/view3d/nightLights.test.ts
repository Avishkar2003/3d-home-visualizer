import { describe, expect, it } from 'vitest'
import { detectRooms, matchRoomShapes, reconcileRooms } from '@/features/editor/utils/roomDetection'
import { MAX_POINT_LIGHTS, nightLights } from '@/features/editor/view3d/nightLights'
import { furniture, rectangleWalls } from '@/test/plan'

describe('nightLights', () => {
  it('lights every lamp at its bulb, then the largest rooms', () => {
    const walls = [...rectangleWalls('a', 0, 0, 6, 4), ...rectangleWalls('b', 10, 0, 2, 2)]
    const detected = detectRooms(walls)
    let n = 0
    const rooms = reconcileRooms([], detected, () => `room-${++n}`)
    const shapes = matchRoomShapes(rooms, detected)
    const lamp = { ...furniture('lamp', 'floor-lamp', 1, 1, 90), scale: { x: 1, y: 1, z: 2 } }
    const lights = nightLights([lamp, furniture('sofa', 'sofa-3', 3, 2)], rooms, shapes, walls)

    expect(lights.map((l) => l.kind)).toEqual(['lamp', 'room', 'room'])
    // The bulb sits 1.42 m up; the lamp is stretched to twice its height.
    expect(lights[0]?.position[1]).toBeCloseTo(2.84)
    // The bigger room comes first and is lit from just under its ceiling.
    expect(lights[1]?.position).toEqual([
      expect.closeTo(3) as number,
      2.35,
      expect.closeTo(2) as number,
    ])
  })

  it('caps the number of lights', () => {
    const lamps = Array.from({ length: 20 }, (_, i) => furniture(`l${i}`, 'floor-lamp', i, 0))
    expect(nightLights(lamps, [], new Map(), [])).toHaveLength(MAX_POINT_LIGHTS)
  })
})
