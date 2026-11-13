import { describe, expect, it } from 'vitest'
import { DOOR_HEIGHT } from '@/features/editor/constants'
import { MeshBuilder, pickId } from '@/features/editor/view3d/geometry/meshBuilder'
import { doorParts, windowParts } from '@/features/editor/view3d/geometry/openingParts'
import { planWallPrisms, wallPrisms } from '@/features/editor/view3d/geometry/wallSolids'
import { door, rectangleWalls, wall, windowOpening } from '@/test/plan'

type Vec = [number, number, number]
const sub = (a: Vec, b: Vec): Vec => [a[0] - b[0], a[1] - b[1], a[2] - b[2]]
const dot = (a: Vec, b: Vec) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
const cross = (a: Vec, b: Vec): Vec => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
]

describe('wallPrisms', () => {
  const w = wall('w', 0, 0, 4, 0, 0.2)

  it('is one full-height prism without openings', () => {
    const prisms = wallPrisms(w, false, false, [])
    expect(prisms).toHaveLength(1)
    expect(prisms[0]).toMatchObject({ bottom: 0, top: 2.7 })
  })

  it('cuts a door: two side pieces and a lintel above it', () => {
    const prisms = planWallPrisms([w], [door('d', 'w', 2, 1)], []).get('w') ?? []
    expect(prisms.map((p) => [p.bottom, p.top])).toEqual([
      [0, 2.7],
      [0, 2.7],
      [DOOR_HEIGHT, 2.7],
    ])
    // The lintel spans the opening (x 1.5 → 2.5).
    const xs = prisms[2]?.outline.map((p) => p.x) ?? []
    expect(Math.min(...xs)).toBeCloseTo(1.5)
    expect(Math.max(...xs)).toBeCloseTo(2.5)
  })

  it('cuts a window: wall below the sill and above the window', () => {
    const prisms = planWallPrisms([w], [], [windowOpening('n', 'w', 2)]).get('w') ?? []
    expect(prisms.map((p) => [p.bottom, p.top])).toEqual([
      [0, 2.7],
      [0, 2.7],
      [0, 0.9],
      [2.1, 2.7],
    ])
  })

  it('extends joined corners so walls meet', () => {
    const walls = rectangleWalls('r', 0, 0, 4, 3, 0.2)
    const top = planWallPrisms(walls, [], []).get('r-top')?.[0]
    const xs = top?.outline.map((p) => p.x) ?? []
    expect(Math.min(...xs)).toBeCloseTo(-0.1)
    expect(Math.max(...xs)).toBeCloseTo(4.1)
  })
})

describe('MeshBuilder', () => {
  it('builds a closed box with outward normals and meter UVs', () => {
    const builder = new MeshBuilder()
    const outline = [
      { x: 0, y: 0 },
      { x: 2, y: 0 },
      { x: 2, y: 1 },
      { x: 0, y: 1 },
    ]
    builder.tag('box', () => {
      builder.prism({ outline, bottom: 0.5, top: 1.5 })
    })
    const { geometry, ranges } = builder.build()
    // 4 sides + top + bottom, 2 triangles each.
    expect(geometry.getAttribute('position').count).toBe(12 * 3)
    expect(ranges).toEqual([{ id: 'box', start: 0, end: 12 }])

    // Every triangle's winding agrees with its stored normal, and normals point
    // away from the box centre (1, 1, 0.5).
    const pos = geometry.getAttribute('position')
    const nor = geometry.getAttribute('normal')
    const vertex = (i: number): Vec => [pos.getX(i), pos.getY(i), pos.getZ(i)]
    for (let t = 0; t < pos.count; t += 3) {
      const [a, b, c] = [vertex(t), vertex(t + 1), vertex(t + 2)]
      const n: Vec = [nor.getX(t), nor.getY(t), nor.getZ(t)]
      expect(dot(cross(sub(b, a), sub(c, a)), n)).toBeGreaterThan(0)
      const centroid: Vec = [
        (a[0] + b[0] + c[0]) / 3,
        (a[1] + b[1] + c[1]) / 3,
        (a[2] + b[2] + c[2]) / 3,
      ]
      expect(dot(sub(centroid, [1, 1, 0.5]), n)).toBeGreaterThan(0)
    }
    const uv = geometry.getAttribute('uv')
    expect(Math.max(...Array.from({ length: uv.count }, (_, i) => uv.getX(i)))).toBeCloseTo(2)
  })

  it('triangulates floors facing up', () => {
    const builder = new MeshBuilder()
    builder.polygon(
      [
        { x: 0, y: 0 },
        { x: 4, y: 0 },
        { x: 4, y: 3 },
        { x: 2, y: 3 },
        { x: 2, y: 1.5 },
        { x: 0, y: 1.5 },
      ],
      0,
      'up',
    )
    const { geometry } = builder.build()
    expect(geometry.getAttribute('position').count).toBe(4 * 3)
    expect(geometry.getAttribute('normal').getY(0)).toBe(1)
  })

  it('maps picked triangles back to objects', () => {
    const ranges = [
      { id: 'a', start: 0, end: 4 },
      { id: 'b', start: 4, end: 10 },
    ]
    expect(pickId(ranges, 0)).toBe('a')
    expect(pickId(ranges, 9)).toBe('b')
    expect(pickId(ranges, 10)).toBeNull()
    expect(pickId(ranges, undefined)).toBeNull()
  })
})

describe('opening parts', () => {
  const w = wall('w', 0, 0, 4, 0, 0.2)

  it('builds a door frame and a leaf opened towards the chosen side', () => {
    const left = doorParts(w, door('d', 'w', 2, 1))
    expect(left.filter((p) => p.material === 'frame')).toHaveLength(3)
    const leaf = left.find((p) => p.material === 'leaf')
    // side 'left' opens towards +y (the wall's left-hand normal).
    expect(Math.max(...(leaf?.prism.outline.map((p) => p.y) ?? []))).toBeGreaterThan(0.5)

    const right = doorParts(w, { ...door('d', 'w', 2, 1), side: 'right' })
    const rightLeaf = right.find((p) => p.material === 'leaf')
    expect(Math.min(...(rightLeaf?.prism.outline.map((p) => p.y) ?? []))).toBeLessThan(-0.5)
  })

  it('builds two leaves for double doors and two panels for sliding doors', () => {
    const double = doorParts(w, { ...door('d', 'w', 2, 1.6), type: 'double' })
    expect(double.filter((p) => p.material === 'leaf')).toHaveLength(2)
    const sliding = doorParts(w, { ...door('d', 'w', 2, 1.6), type: 'sliding' })
    expect(sliding.filter((p) => p.material === 'leaf')).toHaveLength(2)
    expect(sliding.filter((p) => p.material === 'handle')).toHaveLength(0)
  })

  it('builds a window frame with glass between sill and head', () => {
    const parts = windowParts(w, windowOpening('n', 'w', 2, 1.2))
    const glass = parts.find((p) => p.material === 'glass')
    expect(glass?.prism.bottom).toBeCloseTo(0.95)
    expect(glass?.prism.top).toBeCloseTo(2.05)
    // Wide windows get a mullion: 4 frame sides + mullion + sill board.
    expect(parts.filter((p) => p.material === 'frame')).toHaveLength(6)
    expect(parts.every((p) => p.id === 'n')).toBe(true)
  })
})
