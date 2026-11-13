import { describe, expect, it } from 'vitest'
import { floorElevations, roomShapesOf, storeyHeight } from '@/features/editor/utils/floors'
import { emptyFloor } from '@/lib/projects/factory'
import { rectangleWalls } from '@/test/plan'

describe('floor elevations', () => {
  it('stacks each floor on top of the tallest wall below', () => {
    const ground = { walls: rectangleWalls('g', 0, 0, 4, 4).map((w) => ({ ...w, height: 3 })) }
    const empty = { walls: [] }
    expect(storeyHeight(ground)).toBe(3)
    expect(storeyHeight(empty)).toBe(2.7)
    expect(floorElevations([ground, empty, empty])).toEqual([0, 3, 5.7])
  })
})

describe('roomShapesOf', () => {
  it('finds the rooms of a floor that is not being edited, once per floor', () => {
    const floor = { ...emptyFloor('f', 'Floor'), walls: rectangleWalls('r', 0, 0, 4, 3) }
    const withRoom = {
      ...floor,
      rooms: [
        {
          id: 'room',
          label: 'Hall',
          wallIds: floor.walls.map((w) => w.id).sort(),
          floorTexture: null,
          floorColor: '#d6c7b0',
          area: 0,
        },
      ],
    }
    const shapes = roomShapesOf(withRoom)
    expect(shapes.get('room')?.grossArea).toBeCloseTo(12)
    expect(roomShapesOf(withRoom)).toBe(shapes)
  })
})
