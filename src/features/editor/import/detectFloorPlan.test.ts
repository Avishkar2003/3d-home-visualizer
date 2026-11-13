import { describe, expect, it } from 'vitest'
import {
  detectFloorPlan,
  estimateWallThickness,
  openSquare,
  type GapCandidate,
} from '@/features/editor/import/detectFloorPlan'
import { blankImage, fillRect, samplePlanImage, strokeLine } from '@/test/planImage'
import { nth } from '@/test/fixtures'

function maskOf(width: number, height: number, cells: readonly [number, number, number, number][]) {
  const mask = new Uint8Array(width * height)
  for (const [x0, y0, x1, y1] of cells) {
    for (let y = y0; y < y1; y += 1) for (let x = x0; x < x1; x += 1) mask[y * width + x] = 1
  }
  return mask
}

const count = (mask: Uint8Array) => mask.reduce((sum, v) => sum + v, 0)

function gapAt(gaps: readonly GapCandidate[], axis: 'h' | 'v', from: number): GapCandidate {
  const gap = gaps.find((g) => g.axis === axis && Math.abs(g.from - from) <= 1.5)
  if (!gap) throw new Error(`No ${axis} gap at ${String(from)}`)
  return gap
}

describe('openSquare', () => {
  it('erases strokes thinner than the square and keeps thicker bands whole', () => {
    // A 2 px line and a 4 px band, both 30 px long.
    const mask = maskOf(40, 20, [
      [5, 3, 35, 5],
      [5, 10, 35, 14],
    ])
    const opened = openSquare(mask, 40, 20, 3)
    expect(count(opened)).toBe(30 * 4)
    expect(opened[11 * 40 + 20]).toBe(1)
    expect(opened[4 * 40 + 20]).toBe(0)
  })
})

describe('estimateWallThickness', () => {
  it('finds the width of long bands and ignores single-pixel lines', () => {
    const mask = maskOf(200, 200, [
      [10, 10, 190, 15],
      [10, 10, 15, 190],
      [10, 100, 190, 101],
    ])
    expect(estimateWallThickness(mask, 200, 200)).toBe(5)
  })

  it('returns 0 when there are no bands', () => {
    expect(estimateWallThickness(new Uint8Array(100 * 100), 100, 100)).toBe(0)
  })
})

describe('detectFloorPlan', () => {
  const detection = detectFloorPlan(samplePlanImage())

  it('finds the house outline and the typical wall thickness', () => {
    expect(detection.wallThickness).toBe(5)
    const bounds = detection.bounds
    expect(bounds?.minX).toBeCloseTo(40, 0)
    expect(bounds?.minY).toBeCloseTo(40, 0)
    expect(bounds?.maxX).toBeCloseTo(340, 0)
    expect(bounds?.maxY).toBeCloseTo(240, 0)
  })

  it('finds every wall piece and joins them at the corners', () => {
    const horizontal = detection.segments.filter((s) => s.axis === 'h')
    const vertical = detection.segments.filter((s) => s.axis === 'v')
    // Top and bottom are split by the window and the entrance; the middle wall by its door.
    expect(horizontal).toHaveLength(4)
    expect(vertical).toHaveLength(4)
    const top = horizontal.find((s) => s.pos < 50 && s.from < 100)
    const left = vertical.find((s) => s.pos < 50)
    expect(top).toMatchObject({ startJoined: true, endJoined: false })
    // The top wall starts on the left wall's centreline, and vice versa.
    expect(top?.start).toBeCloseTo(left?.pos ?? 0)
    expect(left?.start).toBeCloseTo(top?.pos ?? 0)
    expect(vertical.find((s) => Math.abs(s.pos - 140.5) < 1)?.thickness).toBeCloseTo(3)
  })

  it('reads a window from the lines drawn across its gap', () => {
    const window = gapAt(detection.gaps, 'h', 200)
    expect(window.to).toBeCloseTo(240)
    expect(window.fill).toBeGreaterThanOrEqual(0.9)
    expect(window.door).toBeLessThan(0.6)
  })

  it('reads doors from their swing arcs, with the hinge end and swing side', () => {
    const inner = gapAt(detection.gaps, 'v', 100)
    expect(inner).toMatchObject({ swing: 1, hingeAtFrom: true, double: false })
    expect(inner.door).toBeGreaterThanOrEqual(0.9)

    const entrance = gapAt(detection.gaps, 'h', 260)
    expect(entrance).toMatchObject({ swing: 1, hingeAtFrom: true })
    expect(entrance.door).toBeGreaterThanOrEqual(0.9)
    expect(detection.gaps).toHaveLength(3)
  })

  it('ignores text, coloured dimension lines and marks away from the house', () => {
    const bounds = detection.bounds
    for (const s of detection.segments) {
      expect(s.from).toBeGreaterThanOrEqual((s.axis === 'h' ? bounds?.minX : bounds?.minY) ?? 0)
      expect(s.to).toBeLessThanOrEqual(((s.axis === 'h' ? bounds?.maxX : bounds?.maxY) ?? 0) + 1)
    }
  })

  it('treats transparent pixels as paper', () => {
    const transparent = detectFloorPlan(samplePlanImage([0, 0, 0, 0]))
    expect(transparent.segments).toHaveLength(8)
    expect(transparent.bounds?.maxX).toBeCloseTo(340, 0)
  })

  it('finds nothing in a blank image or one with only thin lines', () => {
    expect(detectFloorPlan(blankImage(300, 200)).bounds).toBeNull()
    const sketch = blankImage(300, 200)
    strokeLine(sketch, 20, 20, 280, 20)
    strokeLine(sketch, 20, 20, 20, 180)
    strokeLine(sketch, 20, 180, 280, 180)
    expect(detectFloorPlan(sketch)).toMatchObject({ segments: [], bounds: null })
  })

  it('keeps thinner inner walls', () => {
    const image = blankImage(300, 200)
    fillRect(image, 20, 20, 280, 26)
    fillRect(image, 20, 174, 280, 180)
    fillRect(image, 20, 20, 26, 180)
    fillRect(image, 274, 20, 280, 180)
    fillRect(image, 149, 26, 152, 174) // 3 px against 6 px outer walls
    const result = detectFloorPlan(image)
    expect(result.wallThickness).toBe(6)
    expect(result.segments).toHaveLength(5)
    expect(
      nth(
        result.segments.filter((s) => s.thickness < 4),
        0,
      ).pos,
    ).toBeCloseTo(150.5)
  })
})
