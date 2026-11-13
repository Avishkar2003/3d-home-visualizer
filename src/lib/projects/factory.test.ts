import { describe, expect, it } from 'vitest'
import {
  createEmptyProjectData,
  DEFAULT_PROJECT_TITLE,
  defaultFloorName,
  duplicateTitle,
  emptyFloor,
  planOf,
  singleFloorData,
  truncateText,
  withPlan,
} from '@/lib/projects/factory'
import { rectangleWalls } from '@/test/plan'
import type { ProjectData } from '@/types/project'

describe('createEmptyProjectData', () => {
  it('creates an empty plan in meters by default, with a ground floor', () => {
    expect(createEmptyProjectData()).toEqual({
      unit: 'm',
      boundary: null,
      floors: [
        {
          id: 'ground',
          name: 'Ground floor',
          walls: [],
          rooms: [],
          doors: [],
          windows: [],
          furniture: [],
          underlay: null,
        },
      ],
      costs: null,
    })
  })

  it('uses the requested unit and returns fresh arrays each time', () => {
    const first = createEmptyProjectData('ft')
    const second = createEmptyProjectData('ft')
    expect(first.unit).toBe('ft')
    expect(first.floors[0]?.walls).not.toBe(second.floors[0]?.walls)
  })
})

describe('floors', () => {
  const walls = rectangleWalls('r', 0, 0, 4, 3)
  const base = singleFloorData({ walls, boundary: { x: 0, y: 0, width: 5, depth: 4 } })
  const twoFloors: ProjectData = { ...base, floors: [...base.floors, emptyFloor('up', 'Loft')] }

  it('names floors from the ground up', () => {
    expect([0, 1, 2, 3, 4].map(defaultFloorName)).toEqual([
      'Ground floor',
      'First floor',
      'Second floor',
      'Third floor',
      'Floor 4',
    ])
  })

  it("views one floor's plan with the shared settings", () => {
    expect(planOf(twoFloors, 'ground')).toMatchObject({ unit: 'm', walls, boundary: { width: 5 } })
    expect(planOf(twoFloors, 'up').walls).toEqual([])
    // Unknown floors fall back to the first.
    expect(planOf(twoFloors, 'nope').walls).toBe(walls)
  })

  it('writes a plan back to its floor, leaving the others alone', () => {
    const plan = planOf(twoFloors, 'up')
    expect(withPlan(twoFloors, 'up', plan)).toBe(twoFloors)
    const changed = withPlan(twoFloors, 'up', { ...plan, walls: walls.slice(0, 1), unit: 'ft' })
    expect(changed.unit).toBe('ft')
    expect(changed.floors[1]?.walls).toHaveLength(1)
    expect(changed.floors[0]).toBe(twoFloors.floors[0])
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
