/// <reference types="node" />
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import {
  CATALOG_CATEGORIES,
  CATALOG_ITEMS,
  getCatalogItem,
  isTintable,
  modelUrl,
  planSymbol,
  searchCatalog,
} from '@/features/editor/catalog/catalog'
import { nth } from '@/test/fixtures'

/** Small parts (handles, door fronts) may stick out by a few millimetres. */
const TOLERANCE = 0.005

describe('catalog', () => {
  it('has 31 items (30 furniture items and a staircase) with unique IDs in known categories', () => {
    expect(CATALOG_ITEMS).toHaveLength(31)
    expect(new Set(CATALOG_ITEMS.map((item) => item.id)).size).toBe(31)
    const categories = new Set<string>(CATALOG_CATEGORIES.map((c) => c.id))
    for (const item of CATALOG_ITEMS) expect(categories.has(item.category)).toBe(true)
    for (const category of categories) {
      expect(CATALOG_ITEMS.some((item) => item.category === category)).toBe(true)
    }
  })

  it.each(CATALOG_ITEMS.map((item) => [item.id, item] as const))(
    '%s: parts fit inside the item size',
    (_id, item) => {
      expect(item.parts.length).toBeGreaterThan(0)
      expect(item.defaultColor).toMatch(/^#[0-9a-f]{6}$/)
      for (const part of item.parts) {
        const grow = part.shape === 'cylinder' && !part.axis ? Math.max(1, part.taper ?? 1) : 1
        expect(Math.abs(part.x) + (part.w * grow) / 2).toBeLessThanOrEqual(
          item.width / 2 + TOLERANCE,
        )
        expect(Math.abs(part.y) + (part.d * grow) / 2).toBeLessThanOrEqual(
          item.depth / 2 + TOLERANCE,
        )
        expect(part.z).toBeGreaterThanOrEqual(0)
        expect(part.z + part.h).toBeLessThanOrEqual(item.height + TOLERANCE)
      }
      // The tallest part reaches the stated height (the size isn't padded).
      expect(Math.max(...item.parts.map((p) => p.z + p.h))).toBeCloseTo(item.height, 2)
    },
  )

  it.each(CATALOG_ITEMS.map((item) => [item.id] as const))(
    '%s: has a generated GLB model',
    (id) => {
      const file = readFileSync(resolve(process.cwd(), 'public/models', `${id}.glb`))
      // GLB header: magic "glTF", version 2.
      expect(file.subarray(0, 4).toString('latin1')).toBe('glTF')
      expect(file.readUInt32LE(4)).toBe(2)
      expect(modelUrl(id)).toBe(`/models/${id}.glb`)
    },
  )

  it('looks items up by ID', () => {
    expect(getCatalogItem('sofa-3')?.name).toBe('Sofa')
    expect(getCatalogItem('nope')).toBeUndefined()
  })

  it('knows which items can be recoloured', () => {
    expect(isTintable(getCatalogItem('sofa-3') ?? nth(CATALOG_ITEMS, 0))).toBe(true)
  })
})

describe('searchCatalog', () => {
  it('matches names, tags and category labels', () => {
    expect(searchCatalog('couch', null).map((item) => item.id)).toEqual(['sofa-3', 'loveseat'])
    expect(searchCatalog('BATHROOM', null).length).toBe(5)
    expect(searchCatalog('bed', 'bedroom').map((item) => item.id)).toContain('bed-double')
  })

  it('requires every word to match', () => {
    expect(searchCatalog('single bed', null).map((item) => item.id)).toEqual(['bed-single'])
    expect(searchCatalog('sofa table', null)).toEqual([])
  })

  it('filters by category', () => {
    const office = searchCatalog('', 'office')
    expect(office.map((item) => item.id)).toEqual(['desk', 'office-chair'])
    expect(searchCatalog('', null)).toHaveLength(31)
  })
})

describe('planSymbol', () => {
  it('draws visible parts lowest first, with the primary colour applied', () => {
    const bed = getCatalogItem('bed-double') ?? nth(CATALOG_ITEMS, 0)
    const shapes = planSymbol(bed, '#123456')
    // Legs are hidden; the pillows (highest) come last.
    expect(shapes.length).toBe(bed.parts.filter((p) => p.plan !== false).length)
    expect(shapes.some((s) => s.color === '#123456')).toBe(true)
    expect(nth(shapes, shapes.length - 1).color).not.toBe('#123456')
  })

  it('uses ellipses for round parts and widens tapered ones', () => {
    const lamp = getCatalogItem('floor-lamp') ?? nth(CATALOG_ITEMS, 0)
    const shapes = planSymbol(lamp, '#000000')
    expect(shapes.every((s) => s.kind === 'ellipse')).toBe(true)
    const plant = getCatalogItem('plant') ?? nth(CATALOG_ITEMS, 0)
    expect(nth(planSymbol(plant, '#ffffff'), 0).w).toBeCloseTo(0.32 * 1.2)
  })
})
