import { describe, expect, it } from 'vitest'
import { PRINT_PALETTE } from '@/features/editor/canvas2d/colors'
import { drawPlan, fitText, planContentBounds } from '@/features/editor/export/drawPlan'
import { detectRooms, matchRoomShapes, reconcileRooms } from '@/features/editor/utils/roomDetection'
import { createEmptyProjectData } from '@/lib/projects/factory'
import { door, furniture, rectangleWalls, windowOpening } from '@/test/plan'
import type { ProjectData } from '@/types/project'

/** Records drawing calls; measureText is 6 px per character. */
function recordingContext() {
  const calls: string[] = []
  const texts: string[] = []
  const target: Record<string, unknown> = {}
  const ctx = new Proxy(target, {
    get(_t, property: string) {
      if (property in target) return target[property]
      if (property === 'measureText') return (text: string) => ({ width: text.length * 6 })
      return (...args: unknown[]) => {
        calls.push(property)
        if (property === 'fillText') texts.push(String(args[0]))
      }
    },
    set(_t, property: string, value: unknown) {
      target[property] = value
      return true
    },
  }) as unknown as CanvasRenderingContext2D
  return { ctx, calls, texts }
}

const walls = rectangleWalls('r', 0, 0, 6, 4, 0.2)
const detected = detectRooms(walls)
const rooms = reconcileRooms([], detected, () => 'room').map((room) => ({
  ...room,
  label: 'Living room',
}))
const data: ProjectData = {
  ...createEmptyProjectData('m'),
  walls,
  rooms,
  doors: [door('d', 'r-bottom', 3)],
  windows: [windowOpening('w', 'r-top', 3)],
  furniture: [furniture('s', 'sofa-3', 3, 1)],
}
const roomShapes = matchRoomShapes(rooms, detected)

describe('planContentBounds', () => {
  it('covers wall outlines and furniture', () => {
    expect(planContentBounds(data)).toEqual({ minX: -0.1, minY: -0.1, maxX: 6.1, maxY: 4.1 })
    expect(planContentBounds(createEmptyProjectData())).toBeNull()
  })
})

describe('fitText', () => {
  const ctx = { measureText: (text: string) => ({ width: text.length * 6 }) } as Pick<
    CanvasRenderingContext2D,
    'measureText'
  >

  it('keeps text that fits and ellipsizes text that does not', () => {
    expect(fitText(ctx, 'Kitchen', 60)).toBe('Kitchen')
    expect(fitText(ctx, 'Living room', 36)).toBe('Livin…')
    expect(fitText(ctx, 'Hall', 3)).toBe('')
  })
})

describe('drawPlan', () => {
  it('draws floors, furniture, walls, openings and labels', () => {
    const { ctx, calls, texts } = recordingContext()
    drawPlan(
      ctx,
      { data, roomShapes },
      {
        scale: 50,
        offsetX: 10,
        offsetY: 10,
        palette: PRINT_PALETTE,
        dimensions: true,
      },
    )
    expect(calls.filter((c) => c === 'fill').length).toBeGreaterThan(10)
    expect(calls).toContain('arc') // door swing
    expect(texts).toContain('Living room')
    expect(texts.some((t) => t.includes('m²'))).toBe(true)
    // Wall dimensions: 6 m and 4 m walls.
    expect(texts).toContain('6.00 m')
    // Every save is balanced by a restore.
    expect(calls.filter((c) => c === 'save').length).toBe(
      calls.filter((c) => c === 'restore').length,
    )
  })

  it('leaves out furniture and labels on request', () => {
    const { ctx, texts, calls } = recordingContext()
    drawPlan(
      ctx,
      { data, roomShapes },
      {
        scale: 50,
        offsetX: 0,
        offsetY: 0,
        palette: PRINT_PALETTE,
        furniture: false,
        labels: false,
      },
    )
    expect(texts).toEqual([])
    expect(calls).not.toContain('ellipse')
  })
})
