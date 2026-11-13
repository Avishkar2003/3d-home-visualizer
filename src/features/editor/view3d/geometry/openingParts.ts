import { add, scale, sub, type Point } from '@/features/editor/utils/geometry'
import { doorSwing, openingSegment } from '@/features/editor/utils/openings'
import { wallDirection, wallNormal } from '@/features/editor/utils/walls'
import { doorTop, type Prism } from '@/features/editor/view3d/geometry/wallSolids'
import type { Door, Wall, WindowOpening } from '@/types/project'

/** Material groups for door and window parts. */
export type OpeningMaterial = 'frame' | 'leaf' | 'glass' | 'handle'

export interface OpeningPart {
  /** Door or window ID (for picking and selection highlight). */
  id: string
  material: OpeningMaterial
  prism: Prism
}

const FRAME = 0.05
const LEAF = 0.04
/** Doors are shown ajar so rooms stay visible and the swing direction is clear. */
const DOOR_OPEN_DEGREES = 70

/** Rectangle from p to q (plan), `half` meters to either side across `across`. */
function slab(p: Point, q: Point, across: Point, half: number): Point[] {
  return [
    add(p, scale(across, half)),
    add(q, scale(across, half)),
    sub(q, scale(across, half)),
    sub(p, scale(across, half)),
  ]
}

export function doorParts(wall: Wall, door: Door): OpeningPart[] {
  const parts: OpeningPart[] = []
  const push = (material: OpeningMaterial, outline: Point[], bottom: number, top: number) => {
    parts.push({ id: door.id, material, prism: { outline, bottom, top } })
  }
  const { hinge, latch, along, opensTowards } = doorSwing(wall, door)
  const top = doorTop(wall.height)
  const frameHalf = wall.thickness / 2 + 0.01
  const across = wallNormal(wall)

  // Frame: two jambs and a head.
  push('frame', slab(hinge, add(hinge, scale(along, FRAME)), across, frameHalf), 0, top)
  push('frame', slab(sub(latch, scale(along, FRAME)), latch, across, frameHalf), 0, top)
  push('frame', slab(hinge, latch, across, frameHalf), top - FRAME, top)

  const leafTop = top - FRAME - 0.005
  const clear = door.width - FRAME * 2
  const angle = (DOOR_OPEN_DEGREES * Math.PI) / 180
  // Leaves pivot on the face of the wall they open towards.
  const face = scale(opensTowards, wall.thickness / 2 - LEAF / 2)

  const leaf = (pivot: Point, direction: Point, length: number) => {
    const open = add(scale(direction, Math.cos(angle)), scale(opensTowards, Math.sin(angle)))
    const perp = { x: -open.y, y: open.x }
    const end = add(pivot, scale(open, length))
    push('leaf', slab(pivot, end, perp, LEAF / 2), 0.01, leafTop)
    const knob = add(pivot, scale(open, length - 0.08))
    push(
      'handle',
      slab(sub(knob, scale(open, 0.06)), add(knob, scale(open, 0.06)), perp, 0.05),
      0.97,
      1,
    )
  }

  if (door.type === 'sliding') {
    const half = clear / 2 + 0.05
    const inner = add(hinge, scale(along, FRAME))
    const outer = sub(latch, scale(along, FRAME))
    // Fixed panel at the latch end; the other panel slid open over it.
    const offsetA = scale(opensTowards, -0.025)
    const offsetB = scale(opensTowards, 0.025)
    push(
      'leaf',
      slab(add(sub(outer, scale(along, half)), offsetA), add(outer, offsetA), along, 0.015),
      0.01,
      leafTop,
    )
    const slid = add(inner, scale(along, clear - half - 0.1))
    push(
      'leaf',
      slab(add(slid, offsetB), add(add(slid, scale(along, half)), offsetB), along, 0.015),
      0.01,
      leafTop,
    )
  } else if (door.type === 'double') {
    leaf(add(add(hinge, scale(along, FRAME)), face), along, clear / 2)
    leaf(add(sub(latch, scale(along, FRAME)), face), scale(along, -1), clear / 2)
  } else {
    leaf(add(add(hinge, scale(along, FRAME)), face), along, clear)
  }
  return parts
}

export function windowParts(wall: Wall, win: WindowOpening): OpeningPart[] {
  const parts: OpeningPart[] = []
  const push = (material: OpeningMaterial, outline: Point[], bottom: number, top: number) => {
    parts.push({ id: win.id, material, prism: { outline, bottom, top } })
  }
  const { a, b, center } = openingSegment(wall, win.offset, win.width)
  const along = wallDirection(wall)
  const across = wallNormal(wall)
  const bottom = win.sillHeight
  const top = Math.min(win.sillHeight + win.height, wall.height)
  const depth = 0.035

  push('frame', slab(a, add(a, scale(along, FRAME)), across, depth), bottom, top)
  push('frame', slab(sub(b, scale(along, FRAME)), b, across, depth), bottom, top)
  push('frame', slab(a, b, across, depth), bottom, bottom + FRAME)
  push('frame', slab(a, b, across, depth), top - FRAME, top)
  if (win.width > 1) {
    push(
      'frame',
      slab(
        sub(center, scale(along, FRAME / 2)),
        add(center, scale(along, FRAME / 2)),
        across,
        depth,
      ),
      bottom + FRAME,
      top - FRAME,
    )
  }
  push(
    'glass',
    slab(add(a, scale(along, FRAME)), sub(b, scale(along, FRAME)), across, 0.006),
    bottom + FRAME,
    top - FRAME,
  )
  // Sill board, sticking out a little on both sides of the wall.
  if (bottom > 0.05) {
    push(
      'frame',
      slab(
        sub(a, scale(along, 0.05)),
        add(b, scale(along, 0.05)),
        across,
        wall.thickness / 2 + 0.04,
      ),
      bottom - 0.03,
      bottom,
    )
  }
  return parts
}
