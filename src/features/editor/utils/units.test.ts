import { describe, expect, it } from 'vitest'
import {
  DEFAULT_GRID_SIZE,
  formatArea,
  formatLength,
  majorGridSpacing,
  METERS_PER_FOOT,
  METERS_PER_INCH,
  parseAngle,
  parseLength,
} from '@/features/editor/utils/units'

describe('formatLength', () => {
  it('formats meters with two decimals', () => {
    expect(formatLength(3.256, 'm')).toBe('3.26 m')
    expect(formatLength(0.15, 'm')).toBe('0.15 m')
  })

  it('formats feet and inches to the nearest inch', () => {
    expect(formatLength(10 * METERS_PER_FOOT + 8 * METERS_PER_INCH, 'ft')).toBe('10′ 8″')
    expect(formatLength(3 * METERS_PER_FOOT, 'ft')).toBe('3′')
    expect(formatLength(5 * METERS_PER_INCH, 'ft')).toBe('5″')
    expect(formatLength(11.6 * METERS_PER_INCH, 'ft')).toBe('1′')
  })
})

describe('formatArea', () => {
  it('formats square meters and square feet', () => {
    expect(formatArea(12.44, 'm')).toBe('12.4 m²')
    expect(formatArea(10, 'ft')).toBe('108 ft²')
  })
})

describe('parseLength', () => {
  it.each([
    ['3.5', 'm', 3.5],
    ['3,5', 'm', 3.5],
    ['3.5 m', 'm', 3.5],
    ['350cm', 'm', 3.5],
    ['3500 mm', 'm', 3.5],
    ['.5', 'm', 0.5],
    ['10', 'ft', 10 * METERS_PER_FOOT],
    ["10'", 'm', 10 * METERS_PER_FOOT],
    ['10\'6"', 'm', 10 * METERS_PER_FOOT + 6 * METERS_PER_INCH],
    ['10 ft 6 in', 'ft', 10 * METERS_PER_FOOT + 6 * METERS_PER_INCH],
    ['10′ 6″', 'ft', 10 * METERS_PER_FOOT + 6 * METERS_PER_INCH],
    ['10ft 6', 'ft', 10 * METERS_PER_FOOT + 6 * METERS_PER_INCH],
    ['126in', 'ft', 126 * METERS_PER_INCH],
    ['2 cm', 'ft', 0.02],
  ] as const)('parses %j (%s) as %f m', (input, unit, expected) => {
    expect(parseLength(input, unit)).toBeCloseTo(expected, 9)
  })

  it.each(['', '  ', 'abc', '-3', '3 meters please', '1/2'])('rejects %j', (input) => {
    expect(parseLength(input, 'm')).toBeNull()
  })

  it('round-trips formatted values', () => {
    expect(parseLength(formatLength(2.75, 'm'), 'm')).toBeCloseTo(2.75)
    const feet = 10 * METERS_PER_FOOT + 8 * METERS_PER_INCH
    expect(parseLength(formatLength(feet, 'ft'), 'ft')).toBeCloseTo(feet)
  })
})

describe('majorGridSpacing', () => {
  it('uses 1 m / 1 ft lines for fine grids and grows for coarse ones', () => {
    expect(majorGridSpacing(DEFAULT_GRID_SIZE.m, 'm')).toBe(1)
    expect(majorGridSpacing(1, 'm')).toBe(5)
    expect(majorGridSpacing(DEFAULT_GRID_SIZE.ft, 'ft')).toBeCloseTo(METERS_PER_FOOT)
    expect(majorGridSpacing(2 * METERS_PER_FOOT, 'ft')).toBeCloseTo(5 * METERS_PER_FOOT)
  })
})

describe('parseAngle', () => {
  it('accepts plain numbers, degree signs and decimal commas', () => {
    expect(parseAngle('90')).toBe(90)
    expect(parseAngle(' -45.5° ')).toBe(-45.5)
    expect(parseAngle('12,5 deg')).toBe(12.5)
  })

  it('rejects other input', () => {
    expect(parseAngle('ninety')).toBeNull()
    expect(parseAngle('')).toBeNull()
  })
})
