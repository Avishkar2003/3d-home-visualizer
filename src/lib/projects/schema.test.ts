import { describe, expect, it } from 'vitest'
import { createEmptyProjectData } from '@/lib/projects/factory'
import {
  parseProject,
  projectDataSchema,
  projectTitleSchema,
  THUMBNAIL_MAX_LENGTH,
} from '@/lib/projects/schema'

const CREATED = new Date('2026-01-01T10:00:00Z')
const UPDATED = new Date('2026-01-02T10:00:00Z')

function rawProject(overrides: Record<string, unknown> = {}) {
  return {
    id: 'p1',
    ownerId: 'owner-1',
    title: 'Beach house',
    thumbnailUrl: null,
    isPublic: false,
    createdAt: CREATED,
    updatedAt: UPDATED,
    data: createEmptyProjectData('m'),
    ...overrides,
  }
}

/** A plan as saved before multi-floor support (one floor's data at the top level). */
const LEGACY_DATA = {
  unit: 'ft',
  walls: [
    {
      id: 'w1',
      x1: 0,
      y1: 0,
      x2: 4,
      y2: 0,
      thickness: 0.15,
      height: 2.7,
      color: '#ffffff',
      texture: null,
    },
  ],
  rooms: [
    {
      id: 'r1',
      label: 'Kitchen',
      wallIds: ['w1'],
      floorTexture: 'oak',
      floorColor: '#c8a165',
      area: 12.5,
    },
  ],
  doors: [
    { id: 'd1', wallId: 'w1', offset: 1, width: 0.9, type: 'single', hinge: 'end', side: 'right' },
  ],
  windows: [{ id: 'n1', wallId: 'w1', offset: 2.5, width: 1.2, height: 1.2, sillHeight: 0.9 }],
  furniture: [
    {
      id: 'f1',
      itemId: 'sofa-3',
      x: 2,
      y: 1,
      rotation: 90,
      scale: { x: 1, y: 1.2, z: 0.9 },
      color: null,
      texture: null,
    },
  ],
  boundary: { x: -0.5, y: 0, width: 12, depth: 9.5 },
  underlay: {
    src: 'data:image/webp;base64,AAAA',
    x: -2,
    y: -1.5,
    width: 16,
    height: 11,
    opacity: 0.5,
    visible: true,
  },
}

const { unit: _unit, boundary: _boundary, underlay: _underlay, ...LEGACY_FLOOR } = LEGACY_DATA

const FULL_DATA = {
  unit: 'ft',
  boundary: LEGACY_DATA.boundary,
  floors: [
    { id: 'ground', name: 'Ground floor', ...LEGACY_FLOOR, underlay: LEGACY_DATA.underlay },
    {
      id: 'f2',
      name: 'Loft',
      walls: [],
      rooms: [],
      doors: [],
      windows: [],
      furniture: [],
      underlay: null,
    },
  ],
  costs: { currency: 'EUR', rates: { 'floor.oak': 80 }, contingency: 15 },
}

describe('parseProject', () => {
  it('accepts a valid record', () => {
    expect(parseProject(rawProject())).toEqual({
      id: 'p1',
      ownerId: 'owner-1',
      title: 'Beach house',
      thumbnailUrl: null,
      isPublic: false,
      createdAt: CREATED,
      updatedAt: UPDATED,
      data: createEmptyProjectData('m'),
    })
  })

  it('defaults a missing thumbnailUrl to null', () => {
    const { thumbnailUrl: _omitted, ...withoutThumbnail } = rawProject()
    expect(parseProject(withoutThumbnail)?.thumbnailUrl).toBeNull()
  })

  it('gives doors saved before Phase 3 the original swing', () => {
    const { hinge: _h, side: _s, ...legacyDoor } = LEGACY_DATA.doors[0] ?? {}
    const parsed = parseProject(rawProject({ data: { ...LEGACY_DATA, doors: [legacyDoor] } }))
    expect(parsed?.data.floors[0]?.doors[0]).toMatchObject({ hinge: 'start', side: 'left' })
  })

  it('turns plans saved before floors existed into a ground floor', () => {
    const parsed = parseProject(rawProject({ data: LEGACY_DATA }))
    expect(parsed?.data).toEqual({
      unit: 'ft',
      boundary: LEGACY_DATA.boundary,
      floors: [
        { id: 'ground', name: 'Ground floor', ...LEGACY_FLOOR, underlay: LEGACY_DATA.underlay },
      ],
      costs: null,
    })
  })

  it('gives plans saved before home sizes existed no size and no tracing image', () => {
    const { boundary: _b, underlay: _u, ...legacy } = LEGACY_DATA
    const parsed = parseProject(rawProject({ data: legacy }))
    expect(parsed?.data.boundary).toBeNull()
    expect(parsed?.data.floors[0]?.underlay).toBeNull()
  })

  it('accepts an inline image thumbnail', () => {
    const thumbnailUrl = 'data:image/webp;base64,AAAA'
    expect(parseProject(rawProject({ thumbnailUrl }))?.thumbnailUrl).toBe(thumbnailUrl)
  })

  it('accepts a fully populated plan with several floors and prices', () => {
    expect(parseProject(rawProject({ data: FULL_DATA }))?.data).toEqual(FULL_DATA)
  })

  it.each([
    ['missing id', { id: undefined }],
    ['missing ownerId', { ownerId: undefined }],
    ['a string updatedAt', { updatedAt: '2026-01-01' }],
    ['an invalid date', { createdAt: new Date('nope') }],
    ['unknown unit', { data: { ...createEmptyProjectData(), unit: 'cm' } }],
    ['missing data arrays', { data: { unit: 'm' } }],
    [
      'non-finite wall coordinate',
      {
        data: {
          ...LEGACY_DATA,
          walls: [{ ...LEGACY_DATA.walls[0], x2: Number.POSITIVE_INFINITY }],
        },
      },
    ],
    [
      'invalid wall color',
      { data: { ...LEGACY_DATA, walls: [{ ...LEGACY_DATA.walls[0], color: 'white' }] } },
    ],
    [
      'unknown door type',
      { data: { ...LEGACY_DATA, doors: [{ ...LEGACY_DATA.doors[0], type: 'revolving' }] } },
    ],
    [
      'a uniform furniture scale',
      { data: { ...LEGACY_DATA, furniture: [{ ...LEGACY_DATA.furniture[0], scale: 1 }] } },
    ],
    ['a thumbnail that is not an image', { thumbnailUrl: 'https://example.com/a.png' }],
    [
      'a home with no width',
      { data: { ...LEGACY_DATA, boundary: { ...LEGACY_DATA.boundary, width: 0 } } },
    ],
    [
      'a tracing image that is not an image',
      {
        data: {
          ...LEGACY_DATA,
          underlay: { ...LEGACY_DATA.underlay, src: 'https://example.com/a.png' },
        },
      },
    ],
    [
      'a tracing image opacity above 1',
      { data: { ...LEGACY_DATA, underlay: { ...LEGACY_DATA.underlay, opacity: 1.5 } } },
    ],
    [
      'an oversized thumbnail',
      { thumbnailUrl: `data:image/png;base64,${'A'.repeat(THUMBNAIL_MAX_LENGTH)}` },
    ],
  ])('rejects a record with %s', (_case, overrides) => {
    expect(parseProject(rawProject(overrides))).toBeNull()
  })

  it('rejects non-objects', () => {
    expect(parseProject(null)).toBeNull()
    expect(parseProject('project')).toBeNull()
  })
})

describe('projectDataSchema', () => {
  it('strips unknown keys from entities', () => {
    const result = projectDataSchema.safeParse({
      ...LEGACY_DATA,
      walls: [{ ...LEGACY_DATA.walls[0], legacy: true }],
    })
    expect(result.success && result.data.floors[0]?.walls[0]).not.toHaveProperty('legacy')
  })
})

describe('projectTitleSchema', () => {
  it('trims surrounding whitespace', () => {
    expect(projectTitleSchema.parse('  Loft  ')).toBe('Loft')
  })

  it('rejects empty and whitespace-only names', () => {
    expect(projectTitleSchema.safeParse('   ').error?.issues[0]?.message).toBe(
      'Enter a project name',
    )
  })

  it('rejects names longer than 100 characters', () => {
    expect(projectTitleSchema.safeParse('x'.repeat(100)).success).toBe(true)
    expect(projectTitleSchema.safeParse('x'.repeat(101)).error?.issues[0]?.message).toBe(
      'Use at most 100 characters',
    )
  })
})
