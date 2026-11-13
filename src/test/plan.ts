import type { Door, FurnitureItem, Wall, WindowOpening } from '@/types/project'

/** Compact builders for plan geometry in tests. */

export function wall(
  id: string,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  thickness = 0.2,
): Wall {
  return { id, x1, y1, x2, y2, thickness, height: 2.7, color: '#ffffff', texture: null }
}

/** Closed rectangle of four walls, clockwise from the top-left corner. */
export function rectangleWalls(
  prefix: string,
  x: number,
  y: number,
  width: number,
  height: number,
  thickness = 0.2,
): Wall[] {
  return [
    wall(`${prefix}-top`, x, y, x + width, y, thickness),
    wall(`${prefix}-right`, x + width, y, x + width, y + height, thickness),
    wall(`${prefix}-bottom`, x + width, y + height, x, y + height, thickness),
    wall(`${prefix}-left`, x, y + height, x, y, thickness),
  ]
}

export function door(id: string, wallId: string, offset: number, width = 0.9): Door {
  return { id, wallId, offset, width, type: 'single', hinge: 'start', side: 'left' }
}

export function windowOpening(
  id: string,
  wallId: string,
  offset: number,
  width = 1.2,
): WindowOpening {
  return { id, wallId, offset, width, height: 1.2, sillHeight: 0.9 }
}

/** A placed catalog item at catalog size. */
export function furniture(
  id: string,
  itemId: string,
  x: number,
  y: number,
  rotation = 0,
): FurnitureItem {
  return { id, itemId, x, y, rotation, scale: { x: 1, y: 1, z: 1 }, color: null, texture: null }
}
