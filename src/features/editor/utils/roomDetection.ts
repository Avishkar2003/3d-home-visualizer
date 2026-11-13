import {
  add,
  distance,
  offsetPolygonInward,
  polygonLabelPoint,
  polygonSignedArea,
  projectOntoSegment,
  scale,
  segmentIntersection,
  sub,
  type Point,
} from '@/features/editor/utils/geometry'
import { createId } from '@/features/editor/utils/ids'
import { JOIN_TOLERANCE, wallEnd, wallLength, wallStart } from '@/features/editor/utils/walls'
import type { Room, Wall } from '@/types/project'

/**
 * Room detection: wall centrelines form a planar graph. Walls are split where
 * they cross or where one wall's end touches another (T-junctions), dangling
 * walls are pruned, and every bounded face of the graph becomes a room.
 */

export interface DetectedRoom {
  /** Stable identity for this face: its sorted wall IDs. */
  key: string
  wallIds: string[]
  /** Outline along the wall centrelines. */
  polygon: Point[]
  /** Area inside the wall centrelines (m²). */
  grossArea: number
  /** Interior floor area, i.e. inside the wall faces (m²). */
  area: number
  /** Where to draw the room's name. */
  labelPoint: Point
}

/** Faces smaller than this (m²) are ignored, e.g. slivers between near-parallel walls. */
export const MIN_ROOM_AREA = 0.25

interface GraphEdge {
  a: number
  b: number
  wallId: string
  thickness: number
}

interface HalfEdge {
  to: number
  edge: number
  angle: number
}

function createVertexRegistry(tolerance: number) {
  const points: Point[] = []
  const cells = new Map<string, number[]>()
  const cellOf = (value: number) => Math.floor(value / tolerance)

  function get(p: Point): number {
    const cx = cellOf(p.x)
    const cy = cellOf(p.y)
    for (let dx = -1; dx <= 1; dx += 1) {
      for (let dy = -1; dy <= 1; dy += 1) {
        for (const id of cells.get(`${cx + dx},${cy + dy}`) ?? []) {
          if (distance(points[id] as Point, p) <= tolerance) return id
        }
      }
    }
    const id = points.length
    points.push(p)
    const key = `${cx},${cy}`
    const bucket = cells.get(key)
    if (bucket) bucket.push(id)
    else cells.set(key, [id])
    return id
  }

  return { get, points }
}

function splitParameters(walls: readonly Wall[]): Map<string, number[]> {
  const splits = new Map<string, number[]>(walls.map((w) => [w.id, [0, 1]]))
  // Bounding boxes (grown by the join tolerance) let most pairs be skipped cheaply.
  const boxes = walls.map((w) => ({
    minX: Math.min(w.x1, w.x2) - JOIN_TOLERANCE,
    minY: Math.min(w.y1, w.y2) - JOIN_TOLERANCE,
    maxX: Math.max(w.x1, w.x2) + JOIN_TOLERANCE,
    maxY: Math.max(w.y1, w.y2) + JOIN_TOLERANCE,
  }))
  for (let i = 0; i < walls.length; i += 1) {
    const a = walls[i] as Wall
    const boxA = boxes[i] as (typeof boxes)[number]
    const a1 = wallStart(a)
    const a2 = wallEnd(a)
    for (let j = i + 1; j < walls.length; j += 1) {
      const boxB = boxes[j] as (typeof boxes)[number]
      if (
        boxB.minX > boxA.maxX ||
        boxB.maxX < boxA.minX ||
        boxB.minY > boxA.maxY ||
        boxB.maxY < boxA.minY
      ) {
        continue
      }
      const b = walls[j] as Wall
      const b1 = wallStart(b)
      const b2 = wallEnd(b)
      const hit = segmentIntersection(a1, a2, b1, b2)
      if (hit) {
        splits.get(a.id)?.push(hit.t)
        splits.get(b.id)?.push(hit.u)
      }
      // Near-miss T-junctions: an endpoint resting (within tolerance) on the other wall.
      for (const endpoint of [a1, a2]) {
        const projection = projectOntoSegment(endpoint, b1, b2)
        if (projection.distance <= JOIN_TOLERANCE) splits.get(b.id)?.push(projection.t)
      }
      for (const endpoint of [b1, b2]) {
        const projection = projectOntoSegment(endpoint, a1, a2)
        if (projection.distance <= JOIN_TOLERANCE) splits.get(a.id)?.push(projection.t)
      }
    }
  }
  return splits
}

export function detectRooms(walls: readonly Wall[], minArea = MIN_ROOM_AREA): DetectedRoom[] {
  const segments = walls.filter((wall) => wallLength(wall) > JOIN_TOLERANCE)
  const splits = splitParameters(segments)
  const registry = createVertexRegistry(JOIN_TOLERANCE)

  // Build the graph's edges (wall pieces between split points).
  const edges: GraphEdge[] = []
  const edgeKeys = new Set<string>()
  for (const wall of segments) {
    const start = wallStart(wall)
    const delta = sub(wallEnd(wall), start)
    const ts = [...new Set(splits.get(wall.id) ?? [0, 1])].sort((m, n) => m - n)
    const vertexIds = ts.map((t) => registry.get(add(start, scale(delta, t))))
    for (let k = 0; k + 1 < vertexIds.length; k += 1) {
      const a = vertexIds[k] as number
      const b = vertexIds[k + 1] as number
      if (a === b) continue
      const key = a < b ? `${a}-${b}` : `${b}-${a}`
      if (edgeKeys.has(key)) continue
      edgeKeys.add(key)
      edges.push({ a, b, wallId: wall.id, thickness: wall.thickness })
    }
  }

  // Prune dangling edges (vertices of degree 1), repeatedly.
  const incident = new Map<number, Set<number>>()
  edges.forEach((edge, index) => {
    for (const v of [edge.a, edge.b]) {
      const set = incident.get(v) ?? new Set<number>()
      set.add(index)
      incident.set(v, set)
    }
  })
  const removed = new Set<number>()
  const queue = [...incident.entries()].filter(([, set]) => set.size === 1).map(([v]) => v)
  while (queue.length > 0) {
    const v = queue.pop() as number
    const set = incident.get(v)
    if (set?.size !== 1) continue
    const edgeIndex = set.values().next().value
    if (edgeIndex === undefined) continue
    removed.add(edgeIndex)
    const edge = edges[edgeIndex] as GraphEdge
    const other = edge.a === v ? edge.b : edge.a
    set.delete(edgeIndex)
    const otherSet = incident.get(other)
    otherSet?.delete(edgeIndex)
    if (otherSet?.size === 1) queue.push(other)
  }

  // Outgoing half-edges per vertex, sorted counter-clockwise by angle.
  const points = registry.points
  const outgoing = new Map<number, HalfEdge[]>()
  edges.forEach((edge, index) => {
    if (removed.has(index)) return
    for (const [from, to] of [
      [edge.a, edge.b],
      [edge.b, edge.a],
    ] as const) {
      const p = points[from] as Point
      const q = points[to] as Point
      const list = outgoing.get(from) ?? []
      list.push({ to, edge: index, angle: Math.atan2(q.y - p.y, q.x - p.x) })
      outgoing.set(from, list)
    }
  })
  for (const list of outgoing.values()) list.sort((m, n) => m.angle - n.angle)

  // Walk faces: at each vertex turn to the next edge clockwise from the one we
  // arrived on. Bounded faces come out with positive signed area.
  const visited = new Set<string>()
  const rooms: DetectedRoom[] = []
  const keyCounts = new Map<string, number>()
  const maxSteps = edges.length * 2 + 4

  for (const [startFrom, list] of outgoing) {
    for (const first of list) {
      if (visited.has(`${startFrom}>${first.to}`)) continue
      const faceVertices: number[] = []
      const faceEdges: number[] = []
      let from = startFrom
      let current = first
      for (let step = 0; step < maxSteps; step += 1) {
        visited.add(`${from}>${current.to}`)
        faceVertices.push(from)
        faceEdges.push(current.edge)
        const nextList = outgoing.get(current.to) ?? []
        const backIndex = nextList.findIndex((h) => h.to === from)
        const next = nextList[(backIndex - 1 + nextList.length) % nextList.length]
        if (!next) break
        from = current.to
        current = next
        if (from === startFrom && current.to === first.to) break
      }

      const polygon = faceVertices.map((v) => points[v] as Point)
      const grossArea = polygonSignedArea(polygon)
      if (grossArea <= minArea) continue

      const faceEdgeData = faceEdges.map((index) => edges[index] as GraphEdge)
      const interior = offsetPolygonInward(
        polygon,
        faceEdgeData.map((edge) => edge.thickness / 2),
      )
      const interiorArea = polygonSignedArea(interior)
      const area = interiorArea > 0 ? interiorArea : 0
      const wallIds = [...new Set(faceEdgeData.map((edge) => edge.wallId))].sort()
      const baseKey = wallIds.join('|')
      const seen = keyCounts.get(baseKey) ?? 0
      keyCounts.set(baseKey, seen + 1)

      rooms.push({
        key: seen === 0 ? baseKey : `${baseKey}#${seen + 1}`,
        wallIds,
        polygon,
        grossArea,
        area,
        labelPoint: polygonLabelPoint(area > 0 ? interior : polygon),
      })
    }
  }

  // Stable reading order (top-to-bottom, then left-to-right) for predictable
  // naming. Compare at centimetre precision so float noise can't reorder a row.
  const cm = (value: number) => Math.round(value * 100)
  return rooms.sort(
    (m, n) => cm(m.labelPoint.y) - cm(n.labelPoint.y) || cm(m.labelPoint.x) - cm(n.labelPoint.x),
  )
}

export const DEFAULT_FLOOR_COLOR = '#d8cbb3'

function jaccard(a: readonly string[], b: readonly string[]): number {
  const setA = new Set(a)
  let shared = 0
  for (const id of b) if (setA.has(id)) shared += 1
  const union = setA.size + b.length - shared
  return union === 0 ? 0 : shared / union
}

function nextRoomLabel(used: Set<string>): string {
  for (let n = 1; ; n += 1) {
    const label = `Room ${n}`
    if (!used.has(label)) {
      used.add(label)
      return label
    }
  }
}

const roundArea = (value: number) => Math.round(value * 100) / 100

/**
 * Carries room metadata (id, name, floor) over to freshly detected faces,
 * matching each face to the previous room sharing most of its walls. New faces
 * get "Room N" names. Returns `previous` itself when nothing changed.
 */
export function reconcileRooms(
  previous: readonly Room[],
  detected: readonly DetectedRoom[],
  makeId: () => string = () => createId('room'),
): Room[] {
  // Only rooms sharing at least one wall can match; index previous rooms by wall.
  const roomsByWall = new Map<string, number[]>()
  previous.forEach((room, index) => {
    for (const wallId of room.wallIds) {
      const list = roomsByWall.get(wallId)
      if (list) list.push(index)
      else roomsByWall.set(wallId, [index])
    }
  })
  const pairs: { score: number; prev: number; det: number }[] = []
  detected.forEach((face, det) => {
    const candidates = new Set(face.wallIds.flatMap((wallId) => roomsByWall.get(wallId) ?? []))
    for (const prev of candidates) {
      const score = jaccard((previous[prev] as Room).wallIds, face.wallIds)
      if (score >= 0.5) pairs.push({ score, prev, det })
    }
  })
  pairs.sort((m, n) => n.score - m.score || m.det - n.det || m.prev - n.prev)

  const prevTaken = new Set<number>()
  const matchFor = new Map<number, number>()
  for (const pair of pairs) {
    if (prevTaken.has(pair.prev) || matchFor.has(pair.det)) continue
    prevTaken.add(pair.prev)
    matchFor.set(pair.det, pair.prev)
  }

  const usedLabels = new Set<string>()
  for (const prevIndex of matchFor.values()) usedLabels.add((previous[prevIndex] as Room).label)

  const result = detected.map((face, det): Room => {
    const prevIndex = matchFor.get(det)
    const area = roundArea(face.area)
    if (prevIndex !== undefined) {
      const room = previous[prevIndex] as Room
      return { ...room, wallIds: face.wallIds, area }
    }
    return {
      id: makeId(),
      label: nextRoomLabel(usedLabels),
      wallIds: face.wallIds,
      floorTexture: null,
      floorColor: DEFAULT_FLOOR_COLOR,
      area,
    }
  })

  const unchanged =
    result.length === previous.length &&
    result.every((room, i) => {
      const old = previous[i] as Room
      return (
        old.id === room.id &&
        old.label === room.label &&
        old.area === room.area &&
        old.wallIds.join('|') === room.wallIds.join('|')
      )
    })
  return unchanged ? (previous as Room[]) : result
}

/** Looks up each stored room's geometry by its wall IDs. */
export function matchRoomShapes(
  rooms: readonly Room[],
  detected: readonly DetectedRoom[],
): Map<string, DetectedRoom> {
  const byKey = new Map(detected.map((face) => [face.key, face]))
  const shapes = new Map<string, DetectedRoom>()
  for (const room of rooms) {
    const face = byKey.get(room.wallIds.join('|'))
    if (face) shapes.set(room.id, face)
  }
  return shapes
}
