import { describe, expect, it } from 'vitest'
import { DOOR_HEIGHT } from '@/features/editor/constants'
import {
  defaultRate,
  estimateCost,
  estimateCsv,
  formatMoney,
  measureQuantities,
  pricedMaterialIds,
} from '@/features/editor/costs/estimate'
import { emptyFloor } from '@/lib/projects/factory'
import { nth } from '@/test/fixtures'
import { door, furniture, rectangleWalls, windowOpening } from '@/test/plan'
import type { Floor } from '@/types/project'

/** A 6 × 4 m room (walls 2.5 m high), oak floor, one door, one 1.2 × 1.2 m window, two chairs. */
function sampleFloor(): Floor {
  const walls = rectangleWalls('r', 0, 0, 6, 4).map((w) => ({ ...w, height: 2.5 }))
  return {
    ...emptyFloor('ground', 'Ground floor'),
    walls: walls.map((w) => (w.id === 'r-left' ? { ...w, texture: 'brick' } : w)),
    rooms: [
      {
        id: 'room',
        label: 'Living room',
        wallIds: walls.map((w) => w.id),
        floorTexture: 'oak',
        floorColor: '#c8a165',
        area: 22,
      },
    ],
    doors: [door('d', 'r-top', 2)],
    windows: [windowOpening('w', 'r-bottom', 3)],
    furniture: [furniture('a', 'armchair', 1, 1), furniture('b', 'armchair', 2, 2)],
  }
}

describe('measureQuantities', () => {
  it('measures wall area without openings, finishes on both sides, floors and items', () => {
    const q = measureQuantities([sampleFloor()])
    const gross = (6 + 4 + 6 + 4) * 2.5
    const openings = 0.9 * DOOR_HEIGHT + 1.2 * 1.2
    expect(q.get('wall.build')?.quantity).toBeCloseTo(gross - openings)
    // The brick wall (4 m × 2.5 m) on both sides; the rest is paint.
    expect(q.get('wall.finish.brick')?.quantity).toBeCloseTo(4 * 2.5 * 2)
    expect(q.get('wall.finish.paint')?.quantity).toBeCloseTo((gross - openings - 10) * 2)
    expect(q.get('floor.oak')).toMatchObject({ quantity: 22, label: 'Flooring: Oak' })
    expect(q.get('door.single')?.quantity).toBe(1)
    expect(q.get('window')?.quantity).toBeCloseTo(1.44)
    expect(q.get('item.armchair')).toMatchObject({ quantity: 2, label: 'Armchair', unit: 'each' })
  })

  it('adds up several floors', () => {
    const floors = [sampleFloor(), { ...sampleFloor(), id: 'up' }]
    expect(measureQuantities(floors).get('item.armchair')?.quantity).toBe(4)
  })
})

describe('estimateCost', () => {
  it('prices every line at the default rates and adds a 10% contingency', () => {
    const estimate = estimateCost([sampleFloor()], null)
    const chairs = estimate.lines.find((l) => l.id === 'item.armchair')
    expect(chairs).toMatchObject({ price: 450, total: 900, custom: false, group: 'furniture' })
    expect(estimate.subtotal).toBeCloseTo(estimate.lines.reduce((s, l) => s + l.total, 0))
    expect(estimate.contingency).toBeCloseTo(estimate.subtotal * 0.1, 1)
    expect(estimate.total).toBeCloseTo(estimate.subtotal + estimate.contingency, 1)
    expect(estimate.groupTotals.furniture).toBe(900)
    // Grouped: walls first, furniture last.
    expect(estimate.lines[0]?.group).toBe('structure')
    expect(estimate.lines.at(-1)?.group).toBe('furniture')
  })

  it('uses custom prices and contingency', () => {
    const estimate = estimateCost([sampleFloor()], {
      currency: 'EUR',
      rates: { 'item.armchair': 300, 'floor.oak': 100 },
      contingency: 0,
    })
    expect(estimate.lines.find((l) => l.id === 'item.armchair')).toMatchObject({
      total: 600,
      custom: true,
    })
    expect(estimate.lines.find((l) => l.id === 'floor.oak')?.total).toBe(2200)
    expect(estimate.total).toBe(estimate.subtotal)
  })

  it('is empty for an empty plan', () => {
    expect(estimateCost([emptyFloor('g', 'Ground')], null)).toMatchObject({ lines: [], total: 0 })
  })

  it('has a default price for every wall and floor material and catalog item', () => {
    for (const id of pricedMaterialIds()) expect(defaultRate(id)).toBeGreaterThan(0)
    expect(defaultRate('item.stairs-straight')).toBeGreaterThan(0)
    expect(defaultRate('item.unknown')).toBe(300)
  })
})

describe('formatting', () => {
  it('formats money in the chosen currency', () => {
    expect(formatMoney(1234.4, 'USD')).toMatch(/1,234/)
    // Invalid codes fall back to plain text.
    expect(formatMoney(10, 'ABCD')).toBe('ABCD 10')
  })

  it('writes CSV with a header, one row per line and the totals, quoting where needed', () => {
    const estimate = estimateCost([sampleFloor()], null)
    const csv = estimateCsv(estimate, 'USD').split('\r\n')
    expect(csv[0]).toBe('Group,Item,Quantity,Unit,Unit price (USD),Total (USD)')
    expect(csv).toContain('Furniture,Armchair,2,each,450,900')
    expect(csv.at(-1)).toBe(`,Total,,,,${String(estimate.total)}`)
    expect(
      estimateCsv({ ...estimate, lines: [{ ...nth(estimate.lines, 0), label: 'A, "B"' }] }, 'USD'),
    ).toContain('"A, ""B"""')
  })
})
