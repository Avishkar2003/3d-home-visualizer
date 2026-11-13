import { BufferGeometry, Float32BufferAttribute, ShapeUtils, Vector2 } from 'three'
import { polygonSignedArea, type Point } from '@/features/editor/utils/geometry'
import type { Prism } from '@/features/editor/view3d/geometry/wallSolids'

/*
 * Builds triangle meshes in world space from plan shapes. Plan (x, y) maps to
 * world (x, height, y); UVs are in meters so textures tile at real size.
 */

type Vec3 = [number, number, number]

/** Triangles [start, end) of a merged mesh that belong to one object (for picking). */
export interface PickRange {
  id: string
  start: number
  end: number
}

export class MeshBuilder {
  private positions: number[] = []
  private normals: number[] = []
  private uvs: number[] = []
  private ranges: PickRange[] = []

  get triangleCount(): number {
    return this.positions.length / 9
  }

  /** Marks the triangles added by `build` as belonging to `id`. */
  tag(id: string, build: () => void): void {
    const start = this.triangleCount
    build()
    if (this.triangleCount > start) this.ranges.push({ id, start, end: this.triangleCount })
  }

  /**
   * Adds a triangle facing along `normal` (its winding is flipped if needed).
   * `uv` holds the three corners' UVs as [u0, v0, u1, v1, u2, v2].
   */
  triangle(a: Vec3, b: Vec3, c: Vec3, normal: Vec3, uv: readonly number[]) {
    const e1: Vec3 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]]
    const e2: Vec3 = [c[0] - a[0], c[1] - a[1], c[2] - a[2]]
    const facing =
      (e1[1] * e2[2] - e1[2] * e2[1]) * normal[0] +
      (e1[2] * e2[0] - e1[0] * e2[2]) * normal[1] +
      (e1[0] * e2[1] - e1[1] * e2[0]) * normal[2]
    const corners = facing < 0 ? ([0, 2, 1] as const) : ([0, 1, 2] as const)
    const points = [a, b, c] as const
    for (const k of corners) {
      const p = points[k]
      this.positions.push(p[0], p[1], p[2])
      this.normals.push(normal[0], normal[1], normal[2])
      this.uvs.push(uv[k * 2] ?? 0, uv[k * 2 + 1] ?? 0)
    }
  }

  /** A planar quad a-b-c-d facing `normal`, with per-corner UVs. */
  quad(a: Vec3, b: Vec3, c: Vec3, d: Vec3, normal: Vec3, uv: readonly [number, number][]) {
    const [ua, ub, uc, ud] = uv as [
      [number, number],
      [number, number],
      [number, number],
      [number, number],
    ]
    this.triangle(a, b, c, normal, [...ua, ...ub, ...uc])
    this.triangle(a, c, d, normal, [...ua, ...uc, ...ud])
  }

  /** A horizontal polygon at `height`, facing up or down. */
  polygon(points: readonly Point[], height: number, facing: 'up' | 'down') {
    if (points.length < 3) return
    const contour = points.map((p) => new Vector2(p.x, p.y))
    const normal: Vec3 = facing === 'up' ? [0, 1, 0] : [0, -1, 0]
    for (const [i = 0, j = 0, k = 0] of ShapeUtils.triangulateShape(contour, [])) {
      const a = points[i] as Point
      const b = points[j] as Point
      const c = points[k] as Point
      this.triangle([a.x, height, a.y], [b.x, height, b.y], [c.x, height, c.y], normal, [
        a.x,
        a.y,
        b.x,
        b.y,
        c.x,
        c.y,
      ])
    }
  }

  /** A vertical prism: side faces plus top and bottom caps. */
  prism({ outline, bottom, top }: Prism) {
    if (outline.length < 3 || top - bottom < 1e-6) return
    // Outward side normals depend on the outline's orientation.
    const orientation = Math.sign(polygonSignedArea(outline)) || 1
    for (let i = 0; i < outline.length; i += 1) {
      const p = outline[i] as Point
      const q = outline[(i + 1) % outline.length] as Point
      const dx = q.x - p.x
      const dy = q.y - p.y
      const len = Math.hypot(dx, dy)
      if (len < 1e-9) continue
      const ux = dx / len
      const uy = dy / len
      // In plan coordinates (y down) the outward normal of a positive-area
      // (clockwise on screen) polygon's edge is (uy, -ux).
      const nx = uy * orientation
      const ny = -ux * orientation
      // u runs along the edge direction in world terms so runs of walls line up.
      const u0 = p.x * ux + p.y * uy
      const u1 = q.x * ux + q.y * uy
      this.quad(
        [p.x, bottom, p.y],
        [q.x, bottom, q.y],
        [q.x, top, q.y],
        [p.x, top, p.y],
        [nx, 0, ny],
        [
          [u0, bottom],
          [u1, bottom],
          [u1, top],
          [u0, top],
        ],
      )
    }
    this.polygon(outline, top, 'up')
    if (bottom > 1e-6) this.polygon(outline, bottom, 'down')
  }

  build(): { geometry: BufferGeometry; ranges: PickRange[] } {
    const geometry = new BufferGeometry()
    geometry.setAttribute('position', new Float32BufferAttribute(this.positions, 3))
    geometry.setAttribute('normal', new Float32BufferAttribute(this.normals, 3))
    geometry.setAttribute('uv', new Float32BufferAttribute(this.uvs, 2))
    geometry.computeBoundingSphere()
    return { geometry, ranges: this.ranges }
  }
}

/** ID of the object that owns triangle `faceIndex`, from a merged mesh's pick ranges. */
export function pickId(ranges: readonly PickRange[], faceIndex: number | null | undefined) {
  if (faceIndex === null || faceIndex === undefined) return null
  let lo = 0
  let hi = ranges.length - 1
  while (lo <= hi) {
    const mid = (lo + hi) >> 1
    const range = ranges[mid] as PickRange
    if (faceIndex < range.start) hi = mid - 1
    else if (faceIndex >= range.end) lo = mid + 1
    else return range.id
  }
  return null
}
