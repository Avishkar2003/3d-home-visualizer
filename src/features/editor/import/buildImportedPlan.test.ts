import { describe, expect, it } from 'vitest'
import {
  buildImportedPlan,
  classifyGap,
  underlayPlacement,
} from '@/features/editor/import/buildImportedPlan'
import {
  detectFloorPlan,
  type Axis,
  type FloorPlanDetection,
  type GapCandidate,
  type GapEnd,
  type WallSegment,
} from '@/features/editor/import/detectFloorPlan'
import { detectRooms } from '@/features/editor/utils/roomDetection'
import { nth } from '@/test/fixtures'
import { samplePlanImage } from '@/test/planImage'

function segment(
  axis: Axis,
  pos: number,
  from: number,
  to: number,
  joins: { start?: number; end?: number } = {},
): WallSegment {
  return {
    axis,
    pos,
    from,
    to,
    start: joins.start ?? from,
    end: joins.end ?? to,
    startJoined: joins.start !== undefined,
    endJoined: joins.end !== undefined,
    thickness: 4,
  }
}

function gap(
  axis: Axis,
  pos: number,
  from: number,
  to: number,
  low: GapEnd,
  high: GapEnd,
  look: Partial<Pick<GapCandidate, 'fill' | 'door' | 'swing' | 'hingeAtFrom' | 'double'>> = {},
): GapCandidate {
  return {
    axis,
    pos,
    from,
    to,
    low,
    high,
    fill: 0,
    door: 0,
    double: false,
    swing: 1,
    hingeAtFrom: true,
    ...look,
  }
}

/** A 100 × 100 px detection; built at 10 × 10 m that's 0.1 m per pixel. */
function detection(segments: WallSegment[], gaps: GapCandidate[] = []): FloorPlanDetection {
  return {
    width: 120,
    height: 120,
    segments,
    gaps,
    bounds: { minX: 0, minY: 0, maxX: 100, maxY: 100 },
    wallThickness: 4,
  }
}

const TEN_METERS = { width: 10, depth: 10, origin: { x: 0, y: 0 } }
const piece = (index: number): GapEnd => ({ kind: 'segment', index })
const crossing = (index: number): GapEnd => ({ kind: 'wall', index })

describe('classifyGap', () => {
  it('closes tiny breaks, and reads doors and windows within sensible widths', () => {
    expect(classifyGap({ door: 0, fill: 0 }, 0.2)).toBe('join')
    expect(classifyGap({ door: 0.9, fill: 1 }, 0.9)).toBe('door')
    expect(classifyGap({ door: 0.5, fill: 1 }, 1.8)).toBe('window')
    expect(classifyGap({ door: 0.9, fill: 0 }, 3.2)).toBeNull()
    expect(classifyGap({ door: 0.3, fill: 0.1 }, 1.2)).toBeNull()
  })
})

describe('buildImportedPlan', () => {
  const sample = detectFloorPlan(samplePlanImage())
  const plan = buildImportedPlan(sample, { width: 15, depth: 10, origin: { x: 2, y: 3 } })

  it('scales the outline to the real size and joins wall pieces across openings', () => {
    expect(plan.walls).toHaveLength(5)
    for (const wall of plan.walls) {
      for (const x of [wall.x1, wall.x2]) expect(x).toBeGreaterThanOrEqual(2)
      for (const x of [wall.x1, wall.x2]) expect(x).toBeLessThanOrEqual(17)
      for (const y of [wall.y1, wall.y2]) expect(y).toBeGreaterThanOrEqual(3)
      for (const y of [wall.y1, wall.y2]) expect(y).toBeLessThanOrEqual(13)
    }
    // The top wall runs the full width, window included; outer walls are 5 px = 0.25 m.
    const top = plan.walls.find((w) => w.y1 === w.y2 && w.y1 < 4)
    expect(top?.x2 ?? 0).toBeGreaterThan(16.5)
    expect(top?.thickness).toBe(0.25)
    const middle = plan.walls.find((w) => w.x1 === w.x2 && w.x1 > 6 && w.x1 < 8)
    expect(middle?.x1).toBeCloseTo(7.05)
    expect(middle?.thickness).toBe(0.15)
  })

  it('places doors with their width, hinge end and swing side', () => {
    expect(plan.doors).toHaveLength(2)
    const middle = plan.walls.findIndex((w) => w.x1 === w.x2 && w.x1 > 6 && w.x1 < 8)
    // Hinged at the top, opening towards +x (the right of a wall running down).
    expect(plan.doors.find((d) => d.wall === middle)).toMatchObject({
      width: 1,
      type: 'single',
      hinge: 'start',
      side: 'right',
    })
    // The entrance opens outwards (+y), the left-hand side of a wall running right.
    const entrance = plan.doors.find((d) => d.wall !== middle)
    expect(entrance).toMatchObject({ hinge: 'start', side: 'left' })
    expect(entrance?.offset).toBeCloseTo(11.4, 1)
  })

  it('places windows', () => {
    expect(plan.windows).toHaveLength(1)
    expect(nth(plan.windows, 0)).toMatchObject({ width: 2 })
    expect(nth(plan.windows, 0).offset).toBeCloseTo(8.85, 1)
  })

  it('produces walls that close into rooms', () => {
    const walls = plan.walls.map((w, i) => ({
      ...w,
      id: `w${String(i)}`,
      height: 2.7,
      color: '#ffffff',
      texture: null,
    }))
    const rooms = detectRooms(walls)
    expect(rooms).toHaveLength(2)
    const total = rooms.reduce((sum, room) => sum + room.grossArea, 0)
    expect(total).toBeGreaterThan(14 * 9.5)
  })

  it('leaves wide, empty gaps open', () => {
    const result = buildImportedPlan(
      detection(
        [segment('h', 2, 0, 30, { start: 2 }), segment('h', 2, 60, 100, { end: 98 })],
        [gap('h', 2, 30, 60, piece(0), piece(1))],
      ),
      TEN_METERS,
    )
    expect(result.walls).toHaveLength(2)
    expect(result.doors).toHaveLength(0)
  })

  it('extends a wall to the crossing wall where its door gap ends', () => {
    const result = buildImportedPlan(
      detection(
        [segment('h', 50, 0, 40, { start: 2 }), segment('v', 62, 0, 100)],
        [
          gap('h', 50, 40, 60, piece(0), crossing(1), {
            door: 0.95,
            hingeAtFrom: false,
            swing: -1,
          }),
        ],
      ),
      TEN_METERS,
    )
    expect(nth(result.walls, 0)).toMatchObject({ x1: 0.2, y1: 5, x2: 6.2, y2: 5 })
    expect(nth(result.doors, 0)).toMatchObject({
      wall: 0,
      width: 2,
      offset: 4.8,
      hinge: 'end',
      side: 'right',
    })
  })

  it('joins loose ends that stop just short of a crossing wall', () => {
    const result = buildImportedPlan(
      detection([segment('h', 50, 0, 100), segment('v', 30, 4, 47)]),
      TEN_METERS,
    )
    expect(nth(result.walls, 1)).toMatchObject({ x1: 3, y1: 0.4, x2: 3, y2: 5 })
  })

  it('returns nothing when no walls were found', () => {
    const empty = { ...detection([]), bounds: null }
    expect(buildImportedPlan(empty, TEN_METERS)).toEqual({ walls: [], doors: [], windows: [] })
  })
})

describe('underlayPlacement', () => {
  it('lines the whole image up with the scaled outline', () => {
    const placed = underlayPlacement(
      { width: 400, height: 300, bounds: { minX: 40, minY: 40, maxX: 340, maxY: 240 } },
      { width: 15, depth: 10, origin: { x: 0, y: 0 } },
    )
    expect(placed.x).toBeCloseTo(-2)
    expect(placed.y).toBeCloseTo(-2)
    expect(placed.width).toBeCloseTo(20)
    expect(placed.height).toBeCloseTo(15)
  })

  it('uses the width of the whole image when there is no outline', () => {
    expect(
      underlayPlacement(
        { width: 400, height: 300, bounds: null },
        { width: 8, depth: 6, origin: { x: 1, y: 2 } },
      ),
    ).toEqual({ x: 1, y: 2, width: 8, height: 6 })
  })
})
