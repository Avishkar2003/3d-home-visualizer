import { describe, expect, it } from 'vitest'
import {
  createEmptyProjectData,
  DEFAULT_PROJECT_TITLE,
  duplicateTitle,
  truncateText,
} from '@/lib/projects/factory'

describe('createEmptyProjectData', () => {
  it('creates an empty plan in meters by default', () => {
    expect(createEmptyProjectData()).toEqual({
      unit: 'm',
      walls: [],
      rooms: [],
      doors: [],
      windows: [],
      furniture: [],
      boundary: null,
      underlay: null,
    })
  })

  it('uses the requested unit and returns fresh arrays each time', () => {
    const first = createEmptyProjectData('ft')
    const second = createEmptyProjectData('ft')
    expect(first.unit).toBe('ft')
    expect(first.walls).not.toBe(second.walls)
  })
})

describe('truncateText', () => {
  it('leaves short text alone', () => {
    expect(truncateText('Loft', 10)).toBe('Loft')
  })

  it('cuts to the maximum UTF-16 length', () => {
    expect(truncateText('abcdef', 4)).toBe('abcd')
  })

  it('never splits an emoji surrogate pair', () => {
    // '🏠' has length 2; only one fits after 'abc' within 5.
    expect(truncateText('abc🏠🏠', 5)).toBe('abc🏠')
    expect(truncateText('abcd🏠', 5)).toBe('abcd')
  })
})

describe('duplicateTitle', () => {
  it('prefixes the original title', () => {
    expect(duplicateTitle('Beach house')).toBe('Copy of Beach house')
  })

  it('falls back to the default title for blank names', () => {
    expect(duplicateTitle('   ')).toBe(`Copy of ${DEFAULT_PROJECT_TITLE}`)
  })

  it('stays within the 100 character limit', () => {
    const result = duplicateTitle('x'.repeat(100))
    expect(result.length).toBe(100)
    expect(result.startsWith('Copy of ')).toBe(true)
  })
})
