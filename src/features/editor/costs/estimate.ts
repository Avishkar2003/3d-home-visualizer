import { getCatalogItem } from '@/features/editor/catalog/catalog'
import { DOOR_HEIGHT } from '@/features/editor/constants'
import { getTexture, texturesFor } from '@/features/editor/materials/textures'
import { wallLength } from '@/features/editor/utils/walls'
import type { CostSettings, Floor } from '@/types/project'

/**
 * Cost estimate from the plan: quantities measured from walls, rooms,
 * openings and furniture, times a price per unit. Prices default to rough
 * examples (US dollars) and can be changed per project. Pure.
 */

export const COST_GROUPS = [
  { id: 'structure', label: 'Walls' },
  { id: 'finishes', label: 'Finishes' },
  { id: 'openings', label: 'Doors and windows' },
  { id: 'furniture', label: 'Furniture' },
] as const

export type CostGroupId = (typeof COST_GROUPS)[number]['id']
export type CostUnit = 'm²' | 'each'

export const DEFAULT_CURRENCY = 'USD'
export const DEFAULT_CONTINGENCY = 10
export const CURRENCIES = [
  'USD',
  'EUR',
  'GBP',
  'INR',
  'AUD',
  'CAD',
  'AED',
  'SGD',
  'JPY',
  'CHF',
] as const

export const DEFAULT_SETTINGS: CostSettings = {
  currency: DEFAULT_CURRENCY,
  rates: {},
  contingency: DEFAULT_CONTINGENCY,
}

/** Example prices per m² of wall (one side) or finish, per door, per m² of window. */
const DEFAULT_RATES: Record<string, number> = {
  'wall.build': 95,
  'wall.finish.paint': 12,
  'wall.finish.plaster': 18,
  'wall.finish.brick': 55,
  'wall.finish.stone': 85,
  'wall.finish.wood-panel': 65,
  'wall.finish.wallpaper': 28,
  'wall.finish.tiles': 60,
  'wall.finish.concrete': 25,
  'wall.finish.marble': 140,
  'floor.plain': 25,
  'floor.oak': 75,
  'floor.walnut': 95,
  'floor.parquet': 85,
  'floor.tiles': 55,
  'floor.stone-tiles': 80,
  'floor.marble': 150,
  'floor.concrete': 35,
  'floor.carpet': 40,
  'door.single': 450,
  'door.double': 900,
  'door.sliding': 1100,
  window: 450,
}

/** Example prices per catalog item. */
const DEFAULT_ITEM_PRICES: Record<string, number> = {
  'sofa-3': 1200,
  loveseat: 850,
  armchair: 450,
  'coffee-table': 250,
  'tv-unit': 400,
  bookshelf: 220,
  'bed-double': 900,
  'bed-single': 450,
  nightstand: 150,
  wardrobe: 800,
  dresser: 450,
  'kitchen-cabinet': 350,
  'kitchen-sink': 600,
  stove: 750,
  fridge: 1100,
  'kitchen-island': 1500,
  'dining-table': 600,
  'round-table': 450,
  'dining-chair': 120,
  'bar-stool': 90,
  toilet: 350,
  bathtub: 900,
  shower: 1200,
  vanity: 650,
  'washing-machine': 600,
  desk: 350,
  'office-chair': 250,
  rug: 200,
  'floor-lamp': 120,
  plant: 60,
  'stairs-straight': 4500,
}
const FALLBACK_ITEM_PRICE = 300

export function defaultRate(id: string): number {
  if (id.startsWith('item.')) return DEFAULT_ITEM_PRICES[id.slice(5)] ?? FALLBACK_ITEM_PRICE
  return DEFAULT_RATES[id] ?? 0
}

export function rateFor(id: string, settings: CostSettings): number {
  return settings.rates[id] ?? defaultRate(id)
}

export interface CostLine {
  /** Rate ID, e.g. `floor.oak` or `item.sofa-3`. */
  id: string
  group: CostGroupId
  label: string
  quantity: number
  unit: CostUnit
  price: number
  total: number
  /** The price was changed from the default. */
  custom: boolean
}

export interface CostEstimate {
  lines: CostLine[]
  subtotal: number
  contingencyPercent: number
  contingency: number
  total: number
  groupTotals: Record<CostGroupId, number>
}

const round2 = (value: number) => Math.round(value * 100) / 100

function textureName(id: string | null, fallback: string): string {
  return id ? (getTexture(id)?.name ?? id) : fallback
}

interface Quantity {
  group: CostGroupId
  label: string
  unit: CostUnit
  quantity: number
}

/** Measures every priced quantity on these floors. */
export function measureQuantities(floors: readonly Floor[]): Map<string, Quantity> {
  const quantities = new Map<string, Quantity>()
  const add = (id: string, entry: Omit<Quantity, 'quantity'>, amount: number) => {
    if (amount <= 0) return
    const current = quantities.get(id)
    if (current) current.quantity += amount
    else quantities.set(id, { ...entry, quantity: amount })
  }

  for (const floor of floors) {
    for (const wall of floor.walls) {
      // Wall area (one side) minus the doors and windows in it.
      let area = wallLength(wall) * wall.height
      for (const door of floor.doors) {
        if (door.wallId === wall.id) area -= door.width * Math.min(DOOR_HEIGHT, wall.height)
      }
      for (const win of floor.windows) {
        if (win.wallId === wall.id) area -= win.width * Math.min(win.height, wall.height)
      }
      area = Math.max(0, area)
      add('wall.build', { group: 'structure', label: 'Walls (built area)', unit: 'm²' }, area)
      // Finishes cover both sides of every wall.
      const finish = wall.texture && getTexture(wall.texture) ? wall.texture : null
      add(
        finish ? `wall.finish.${finish}` : 'wall.finish.paint',
        {
          group: 'finishes',
          label: `Wall finish: ${textureName(finish, 'Paint')}`,
          unit: 'm²',
        },
        area * 2,
      )
    }
    for (const room of floor.rooms) {
      const finish = room.floorTexture && getTexture(room.floorTexture) ? room.floorTexture : null
      add(
        finish ? `floor.${finish}` : 'floor.plain',
        { group: 'finishes', label: `Flooring: ${textureName(finish, 'Plain')}`, unit: 'm²' },
        room.area,
      )
    }
    for (const door of floor.doors) {
      const label = { single: 'Single doors', double: 'Double doors', sliding: 'Sliding doors' }[
        door.type
      ]
      add(`door.${door.type}`, { group: 'openings', label, unit: 'each' }, 1)
    }
    for (const win of floor.windows) {
      add('window', { group: 'openings', label: 'Windows', unit: 'm²' }, win.width * win.height)
    }
    for (const item of floor.furniture) {
      const name = getCatalogItem(item.itemId)?.name ?? item.itemId
      add(`item.${item.itemId}`, { group: 'furniture', label: name, unit: 'each' }, 1)
    }
  }
  return quantities
}

/** Prices the measured quantities and adds the contingency. */
export function estimateCost(
  floors: readonly Floor[],
  settings: CostSettings | null,
): CostEstimate {
  const effective = settings ?? DEFAULT_SETTINGS
  const order = new Map(COST_GROUPS.map((g, i) => [g.id, i]))
  const lines = [...measureQuantities(floors)]
    .map(([id, q]): CostLine => {
      const quantity = q.unit === 'each' ? q.quantity : round2(q.quantity)
      const price = rateFor(id, effective)
      return {
        id,
        ...q,
        quantity,
        price,
        total: round2(quantity * price),
        custom: effective.rates[id] !== undefined,
      }
    })
    .sort(
      (a, b) =>
        (order.get(a.group) ?? 0) - (order.get(b.group) ?? 0) || a.label.localeCompare(b.label),
    )
  const groupTotals = Object.fromEntries(COST_GROUPS.map((g) => [g.id, 0])) as Record<
    CostGroupId,
    number
  >
  for (const line of lines) groupTotals[line.group] = round2(groupTotals[line.group] + line.total)
  const subtotal = round2(lines.reduce((sum, line) => sum + line.total, 0))
  const contingency = round2((subtotal * effective.contingency) / 100)
  return {
    lines,
    subtotal,
    contingencyPercent: effective.contingency,
    contingency,
    total: round2(subtotal + contingency),
    groupTotals,
  }
}

/** Every wall and floor material that has a price, for completeness checks. */
export function pricedMaterialIds(): string[] {
  return [
    ...texturesFor('wall').map((t) => `wall.finish.${t.id}`),
    ...texturesFor('floor').map((t) => `floor.${t.id}`),
  ]
}

export function formatMoney(amount: number, currency: string): string {
  try {
    return new Intl.NumberFormat(undefined, {
      style: 'currency',
      currency,
      maximumFractionDigits: 0,
    }).format(amount)
  } catch {
    return `${currency} ${Math.round(amount).toLocaleString()}`
  }
}

/** The estimate as CSV (Excel-friendly), one row per line plus the totals. */
export function estimateCsv(estimate: CostEstimate, currency: string): string {
  const cell = (value: string | number) => {
    const text = String(value)
    return /[",\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text
  }
  const groupLabel = new Map<string, string>(COST_GROUPS.map((g) => [g.id, g.label]))
  const rows: (string | number)[][] = [
    ['Group', 'Item', 'Quantity', 'Unit', `Unit price (${currency})`, `Total (${currency})`],
    ...estimate.lines.map((line) => [
      groupLabel.get(line.group) ?? line.group,
      line.label,
      line.quantity,
      line.unit,
      line.price,
      line.total,
    ]),
    [],
    ['', 'Subtotal', '', '', '', estimate.subtotal],
    ['', `Contingency (${String(estimate.contingencyPercent)}%)`, '', '', '', estimate.contingency],
    ['', 'Total', '', '', '', estimate.total],
  ]
  return rows.map((row) => row.map(cell).join(',')).join('\r\n')
}
