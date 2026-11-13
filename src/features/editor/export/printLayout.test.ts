import { describe, expect, it } from 'vitest'
import { chooseScale, layoutPage, scaleBar } from '@/features/editor/export/printLayout'

describe('chooseScale', () => {
  it('picks the largest standard scale that fits', () => {
    // 12 m across 273 mm needs 1:44 → 1:50.
    expect(chooseScale(12, 8, 273, 160)).toBe(50)
    expect(chooseScale(2, 1, 273, 160)).toBe(10)
    // Huge plans fall back to round thousands.
    expect(chooseScale(10_000, 10, 273, 160)).toBe(37_000)
  })
})

describe('layoutPage', () => {
  it('turns the page for wide plans and centres the plan at true scale', () => {
    // Printable area on landscape A4: 273 × 158 mm, so 12 × 7 m fits at 1:50.
    const page = layoutPage(12, 7, 'a4', 'auto')
    expect(page).toMatchObject({ width: 297, height: 210, orientation: 'landscape', scale: 50 })
    expect(page.plan.width).toBeCloseTo(240)
    expect(page.plan.height).toBeCloseTo(140)
    expect(page.plan.x + page.plan.width / 2).toBeCloseTo(297 / 2)
    // The plan stays inside the margins and below the header.
    expect(page.plan.y).toBeGreaterThanOrEqual(page.header.y + page.header.height)
    expect(page.plan.y + page.plan.height).toBeLessThanOrEqual(page.footer.y)
  })

  it('respects an explicit orientation', () => {
    expect(layoutPage(12, 8, 'a3', 'portrait')).toMatchObject({
      width: 297,
      height: 420,
      orientation: 'portrait',
    })
  })
})

describe('scaleBar', () => {
  it('picks a round length that fits', () => {
    // 1:100 on paper: 10 mm per meter; at most 60 mm → 5 m.
    expect(scaleBar('m', 10, 60)).toEqual({ meters: 5, length: 50, label: '5 m' })
  })

  it('uses feet for imperial plans', () => {
    const bar = scaleBar('ft', 10, 60)
    expect(bar.label).toBe('10 ft')
    expect(bar.length).toBeCloseTo(30.48)
  })
})
