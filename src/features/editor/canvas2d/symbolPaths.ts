import { add, cross, scale, sub, type Point } from '@/features/editor/utils/geometry'
import { doorSwing, openingSegment } from '@/features/editor/utils/openings'
import { wallNormal } from '@/features/editor/utils/walls'
import type { Door, Wall } from '@/types/project'

/**
 * Path-building calls shared by Konva's Context and the browser's
 * CanvasRenderingContext2D, so plan symbols are traced by one piece of code
 * for the editor (Konva), exports and thumbnails (plain canvas).
 */
export interface PathTarget {
  beginPath(): void
  moveTo(x: number, y: number): void
  lineTo(x: number, y: number): void
  arc(x: number, y: number, radius: number, start: number, end: number, ccw?: boolean): void
  rect(x: number, y: number, width: number, height: number): void
  ellipse(
    x: number,
    y: number,
    radiusX: number,
    radiusY: number,
    rotation: number,
    start: number,
    end: number,
  ): void
  roundRect(x: number, y: number, width: number, height: number, radius: number): void
}

/** Quarter-circle swing from the leaf (pointing `open`) back to the wall (pointing `closed`). */
function swingArc(target: PathTarget, pivot: Point, radius: number, open: Point, closed: Point) {
  const leafEnd = add(pivot, scale(open, radius))
  target.moveTo(pivot.x, pivot.y)
  target.lineTo(leafEnd.x, leafEnd.y)
  // Canvas angles grow clockwise on screen; go the short (90°) way round.
  target.arc(
    pivot.x,
    pivot.y,
    radius,
    Math.atan2(open.y, open.x),
    Math.atan2(closed.y, closed.x),
    cross(open, closed) < 0,
  )
}

/**
 * Door plan symbol (to be stroked): jambs plus a swing arc (single/double) or
 * offset panels (sliding), honouring the door's hinge end and opening side.
 */
export function traceDoorSymbol(
  target: PathTarget,
  wall: Wall,
  door: Pick<Door, 'offset' | 'width' | 'type' | 'hinge' | 'side'>,
): void {
  const { width, type } = door
  const { center } = openingSegment(wall, door.offset, width)
  const { hinge, latch, along, opensTowards } = doorSwing(wall, door)
  const n = wallNormal(wall)
  const half = wall.thickness / 2

  for (const p of [hinge, latch]) {
    const outer = add(p, scale(n, half))
    const inner = sub(p, scale(n, half))
    target.moveTo(outer.x, outer.y)
    target.lineTo(inner.x, inner.y)
  }
  if (type === 'sliding') {
    // Two panels either side of the centreline; the hinge end's panel sits on the opening side.
    const shift = half / 2
    const p1 = add(hinge, scale(opensTowards, shift))
    const p2 = add(add(center, scale(along, width * 0.05)), scale(opensTowards, shift))
    const p3 = sub(add(center, scale(along, -width * 0.05)), scale(opensTowards, shift))
    const p4 = sub(latch, scale(opensTowards, shift))
    target.moveTo(p1.x, p1.y)
    target.lineTo(p2.x, p2.y)
    target.moveTo(p3.x, p3.y)
    target.lineTo(p4.x, p4.y)
  } else if (type === 'double') {
    swingArc(target, hinge, width / 2, opensTowards, along)
    swingArc(target, latch, width / 2, opensTowards, scale(along, -1))
  } else {
    swingArc(target, hinge, width, opensTowards, along)
  }
}

/** One furniture symbol shape (a fresh path), centred on (cx, cy). */
export function traceFurnitureShape(
  target: PathTarget,
  kind: 'rect' | 'ellipse',
  cx: number,
  cy: number,
  w: number,
  d: number,
  radius: number,
): void {
  target.beginPath()
  if (kind === 'ellipse') {
    target.ellipse(cx, cy, w / 2, d / 2, 0, 0, Math.PI * 2)
  } else if (radius > 0) {
    target.roundRect(cx - w / 2, cy - d / 2, w, d, Math.min(radius, w / 2, d / 2))
  } else {
    target.rect(cx - w / 2, cy - d / 2, w, d)
  }
}
