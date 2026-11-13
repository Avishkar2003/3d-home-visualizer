import { describe, expect, it } from 'vitest'
import { hitTest, idsInRect } from '@/features/editor/utils/hitTest'
import { detectRooms, matchRoomShapes, reconcileRooms } from '@/features/editor/utils/roomDetection'
import { createEmptyProjectData } from '@/lib/projects/factory'
import { door, furniture, rectangleWalls, windowOpening } from '@/test/plan'
import type { ProjectData } from '@/types/project'

const walls = rectangleWalls('r', 0, 0, 4, 3, 0.2)
const detected = detectRooms(walls)
const rooms = reconcileRooms([], detected, () => 'room')
const data: ProjectData = {
  ...createEmptyProjectData(),
  walls,
  rooms,
  doors: [door('d', 'r-top', 1)],
  windows: [windowOpening('w', 'r-right', 1.5)],
}
const roomShapes = matchRoomShapes(rooms, detected)

// A nightstand (0.5 × 0.4 m) standing on a 2 × 1.4 m rug, both centred at (2, 1.5).
const furnished: ProjectData = {
  ...data,
  furniture: [furniture('stand', 'nightstand', 2, 1.5), furniture('rug', 'rug', 2, 1.5)],
}
const hitFurnished = (x: number, y: number, handleFurnitureId: string | null = null) =>
  hitTest({
    data: furnished,
    roomShapes,
    point: { x, y },
    tolerance: 0.05,
    handleFurnitureId,
    handleRadius: 0.1,
    rotateHandleOffset: 0.4,
  })

const hit = (x: number, y: number, handleWallId: string | null = null) =>
  hitTest({ data, roomShapes, point: { x, y }, tolerance: 0.05, handleWallId })

describe('hitTest', () => {
  it('finds doors and windows before their walls', () => {
    expect(hit(1, 0.05)).toEqual({ kind: 'door', id: 'd' })
    expect(hit(4, 1.5)).toEqual({ kind: 'window', id: 'w' })
  })

  it('finds walls within half their thickness plus tolerance', () => {
    expect(hit(3, 0.12)).toEqual({ kind: 'wall', id: 'r-top' })
    expect(hit(3, 0.2)).toEqual({ kind: 'room', id: 'room' })
  })

  it('finds rooms by their interior', () => {
    expect(hit(2, 1.5)).toEqual({ kind: 'room', id: 'room' })
    expect(hit(10, 10)).toBeNull()
  })

  it('prefers endpoint handles of the selected wall', () => {
    expect(hit(4, 0, 'r-right')).toEqual({ kind: 'endpoint', wallId: 'r-right', end: 'start' })
    expect(hit(4, 0)).toEqual({ kind: 'wall', id: 'r-top' })
  })
})

describe('hitTest with furniture', () => {
  it('picks the top-most item; rugs lie underneath everything', () => {
    expect(hitFurnished(2, 1.5)).toEqual({ kind: 'furniture', id: 'stand' })
    expect(hitFurnished(1.2, 1.5)).toEqual({ kind: 'furniture', id: 'rug' })
    expect(hitFurnished(3.5, 2.8)).toEqual({ kind: 'room', id: 'room' })
  })

  it('finds resize corners and the rotate handle of the selected item', () => {
    // Nightstand corners at (1.75, 1.3) … (2.25, 1.7); rotate handle 0.4 m behind (y = 0.9).
    expect(hitFurnished(1.76, 1.31, 'stand')).toEqual({ kind: 'resize', id: 'stand', corner: 0 })
    expect(hitFurnished(2.24, 1.69, 'stand')).toEqual({ kind: 'resize', id: 'stand', corner: 2 })
    expect(hitFurnished(2, 0.9, 'stand')).toEqual({ kind: 'rotate', id: 'stand' })
    expect(hitFurnished(2, 0.9)).toEqual({ kind: 'furniture', id: 'rug' })
  })

  it('includes furniture centred inside a selection box', () => {
    expect(idsInRect({ minX: 1.9, minY: 1.4, maxX: 2.1, maxY: 1.6 }, furnished).sort()).toEqual([
      'rug',
      'stand',
    ])
  })
})

describe('idsInRect', () => {
  it('selects touched walls and openings centred inside', () => {
    expect(idsInRect({ minX: -0.5, minY: -0.5, maxX: 1.6, maxY: 0.5 }, data).sort()).toEqual(
      ['d', 'r-left', 'r-top'].sort(),
    )
  })
})
