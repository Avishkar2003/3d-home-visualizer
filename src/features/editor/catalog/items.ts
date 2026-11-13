import type { CatalogItem, FurniturePart, MaterialSlot } from '@/features/editor/catalog/types'

/*
 * The 30 starter items. Sizes are meters; each item's origin is its centre on
 * the floor and its front faces +y (down on the plan), so a sofa placed against
 * a top wall faces into the room.
 */

type PartOptions = Partial<Pick<FurniturePart, 'color' | 'radius' | 'taper' | 'axis' | 'plan'>>

function box(
  x: number,
  y: number,
  z: number,
  w: number,
  d: number,
  h: number,
  slot: MaterialSlot,
  options: PartOptions = {},
): FurniturePart {
  return { shape: 'box', x, y, z, w, d, h, slot, ...options }
}

function cylinder(
  x: number,
  y: number,
  z: number,
  w: number,
  d: number,
  h: number,
  slot: MaterialSlot,
  options: PartOptions = {},
): FurniturePart {
  return { shape: 'cylinder', x, y, z, w, d, h, slot, ...options }
}

function sphere(
  x: number,
  y: number,
  z: number,
  size: number,
  height: number,
  slot: MaterialSlot,
): FurniturePart {
  return { shape: 'sphere', x, y, z, w: size, d: size, h: height, slot }
}

/** Four legs inset from the corners of a w × d footprint (hidden in the plan symbol). */
function legs(
  w: number,
  d: number,
  inset: number,
  height: number,
  size: number,
  slot: MaterialSlot,
  { round = false, z = 0, y = 0 }: { round?: boolean; z?: number; y?: number } = {},
): FurniturePart[] {
  const dx = w / 2 - inset - size / 2
  const dy = d / 2 - inset - size / 2
  const make = round ? cylinder : box
  return [-1, 1].flatMap((sx) =>
    [-1, 1].map((sy) => make(sx * dx, y + sy * dy, z, size, size, height, slot, { plan: false })),
  )
}

/** Sofas and armchairs: base, back, arms and one seat/back cushion per seat. */
function seating(width: number, seats: number): FurniturePart[] {
  const depth = 0.92
  const arm = 0.14
  const inner = width - arm * 2
  const cushion = inner / seats
  const parts: FurniturePart[] = [
    ...legs(width, depth, 0.06, 0.08, 0.05, 'darkWood', { round: true }),
    box(0, 0.04, 0.08, width, 0.84, 0.3, 'primary', { radius: 0.03 }),
    box(0, -0.33, 0.08, width, 0.26, 0.77, 'primary', { radius: 0.06 }),
    box(-(width - arm) / 2, 0.04, 0.08, arm, 0.84, 0.54, 'primary', { radius: 0.05 }),
    box((width - arm) / 2, 0.04, 0.08, arm, 0.84, 0.54, 'primary', { radius: 0.05 }),
  ]
  for (let i = 0; i < seats; i += 1) {
    const x = -inner / 2 + cushion * (i + 0.5)
    parts.push(
      box(x, 0.08, 0.38, cushion - 0.01, 0.62, 0.14, 'primary', { radius: 0.05 }),
      box(x, -0.17, 0.48, cushion - 0.02, 0.18, 0.36, 'primary', { radius: 0.07 }),
    )
  }
  return parts
}

const BOOK_COLORS = ['#b91c1c', '#1d4ed8', '#15803d', '#a16207', '#6d28d9', '#0f766e', '#be185d']

/** A row of books of varying width and height standing on a shelf at height `z`. */
function books(z: number, from: number, to: number, seed: number): FurniturePart[] {
  const parts: FurniturePart[] = []
  let x = from
  let i = seed
  while (x < to) {
    const w = 0.03 + ((i * 7) % 4) * 0.01
    const h = 0.22 + ((i * 5) % 5) * 0.02
    if (x + w > to) break
    parts.push(
      box(x + w / 2, 0.01, z, w, 0.22, h, 'book', {
        color: BOOK_COLORS[i % BOOK_COLORS.length],
        plan: false,
      }),
    )
    x += w + 0.004
    i += 1
  }
  return parts
}

/** Base kitchen cabinet body: plinth, carcass, door front, worktop and handle. */
function kitchenBase(width: number): FurniturePart[] {
  return [
    box(0, -0.03, 0, width - 0.04, 0.5, 0.1, 'black', { plan: false }),
    box(0, -0.02, 0.1, width, 0.56, 0.76, 'primary'),
    box(0, 0.27, 0.12, width - 0.004, 0.02, 0.72, 'primary', { plan: false }),
    box(0, 0, 0.86, width, 0.6, 0.04, 'counter'),
    box(0, 0.285, 0.7, Math.min(0.3, width / 2), 0.01, 0.015, 'metal', { plan: false }),
  ]
}

function bed(width: number, length: number, pillows: number): FurniturePart[] {
  const half = length / 2
  const parts: FurniturePart[] = [
    box(0, -half + 0.05, 0, width, 0.1, 1, 'wood'),
    ...legs(width, length - 0.1, 0.04, 0.05, 0.06, 'darkWood', { y: 0.05 }),
    box(0, 0.05, 0.05, width, length - 0.1, 0.25, 'wood'),
    box(0, 0.05, 0.3, width - 0.08, length - 0.16, 0.2, 'white', { radius: 0.04 }),
    box(
      0,
      0.05 + (length - 0.1) * 0.12,
      0.5,
      width - 0.04,
      (length - 0.1) * 0.76,
      0.06,
      'primary',
      {
        radius: 0.03,
      },
    ),
  ]
  const pillowWidth = (width - 0.2) / pillows
  for (let i = 0; i < pillows; i += 1) {
    const x = -(width - 0.2) / 2 + pillowWidth * (i + 0.5)
    parts.push(
      box(x, -half + 0.33, 0.5, pillowWidth - 0.06, 0.36, 0.14, 'cushion', { radius: 0.06 }),
    )
  }
  return parts
}

export const CATALOG_ITEMS: readonly CatalogItem[] = [
  // ---- Living room ----
  {
    id: 'sofa-3',
    name: 'Sofa',
    category: 'living',
    width: 2.1,
    depth: 0.92,
    height: 0.85,
    tags: ['couch', '3-seater', 'seating', 'lounge'],
    defaultColor: '#6b7280',
    parts: seating(2.1, 3),
  },
  {
    id: 'loveseat',
    name: 'Loveseat',
    category: 'living',
    width: 1.5,
    depth: 0.92,
    height: 0.85,
    tags: ['sofa', 'couch', '2-seater', 'seating'],
    defaultColor: '#8b7d6b',
    parts: seating(1.5, 2),
  },
  {
    id: 'armchair',
    name: 'Armchair',
    category: 'living',
    width: 0.9,
    depth: 0.92,
    height: 0.85,
    tags: ['chair', 'seating', 'lounge chair'],
    defaultColor: '#4d7c6f',
    parts: seating(0.9, 1),
  },
  {
    id: 'coffee-table',
    name: 'Coffee table',
    category: 'living',
    width: 1.2,
    depth: 0.6,
    height: 0.42,
    tags: ['table', 'low table'],
    defaultColor: '#a47551',
    parts: [
      box(0, 0, 0.38, 1.2, 0.6, 0.04, 'primary', { radius: 0.01 }),
      ...legs(1.2, 0.6, 0.05, 0.38, 0.04, 'primary'),
      box(0, 0, 0.1, 1.06, 0.46, 0.02, 'primary', { plan: false }),
    ],
  },
  {
    id: 'tv-unit',
    name: 'TV unit',
    category: 'living',
    width: 1.6,
    depth: 0.45,
    height: 1.34,
    tags: ['television', 'media', 'console', 'cabinet'],
    defaultColor: '#8b6b4a',
    parts: [
      ...legs(1.6, 0.45, 0.04, 0.05, 0.04, 'black'),
      box(0, 0, 0.05, 1.6, 0.45, 0.42, 'primary'),
      box(-0.4, 0.226, 0.25, 0.2, 0.002, 0.015, 'metal', { plan: false }),
      box(0.4, 0.226, 0.25, 0.2, 0.002, 0.015, 'metal', { plan: false }),
      box(0, -0.04, 0.47, 0.32, 0.2, 0.02, 'black'),
      box(0, -0.06, 0.49, 0.06, 0.04, 0.14, 'black', { plan: false }),
      box(0, -0.02, 0.62, 1.24, 0.05, 0.72, 'screen'),
    ],
  },
  {
    id: 'bookshelf',
    name: 'Bookshelf',
    category: 'living',
    width: 0.9,
    depth: 0.32,
    height: 1.9,
    tags: ['shelf', 'shelves', 'books', 'storage'],
    defaultColor: '#d6c3a5',
    parts: [
      box(-0.44, 0, 0, 0.02, 0.32, 1.9, 'primary'),
      box(0.44, 0, 0, 0.02, 0.32, 1.9, 'primary'),
      box(0, 0, 1.88, 0.86, 0.32, 0.02, 'primary'),
      box(0, 0, 0, 0.86, 0.32, 0.06, 'primary', { plan: false }),
      box(0, -0.155, 0.06, 0.86, 0.01, 1.82, 'primary', { plan: false }),
      ...[0.42, 0.8, 1.18, 1.52].map((z) =>
        box(0, 0, z, 0.86, 0.3, 0.02, 'primary', { plan: false }),
      ),
      ...[0.06, 0.44, 0.82, 1.2, 1.54].flatMap((z, row) =>
        books(z, -0.42, row % 2 === 0 ? 0.3 : 0.18, row * 3),
      ),
    ],
  },

  // ---- Bedroom ----
  {
    id: 'bed-double',
    name: 'Double bed',
    category: 'bedroom',
    width: 1.6,
    depth: 2.1,
    height: 1,
    tags: ['bed', 'queen', 'king', 'sleep'],
    defaultColor: '#93a5c4',
    parts: bed(1.6, 2.1, 2),
  },
  {
    id: 'bed-single',
    name: 'Single bed',
    category: 'bedroom',
    width: 0.95,
    depth: 2.05,
    height: 1,
    tags: ['bed', 'twin', 'kids', 'sleep'],
    defaultColor: '#c4a68f',
    parts: bed(0.95, 2.05, 1),
  },
  {
    id: 'nightstand',
    name: 'Nightstand',
    category: 'bedroom',
    width: 0.5,
    depth: 0.4,
    height: 0.55,
    tags: ['bedside table', 'night table', 'drawer'],
    defaultColor: '#a47551',
    parts: [
      ...legs(0.5, 0.38, 0.02, 0.05, 0.04, 'darkWood', { y: -0.01 }),
      box(0, -0.01, 0.05, 0.5, 0.38, 0.5, 'primary', { radius: 0.01 }),
      box(0, 0.19, 0.08, 0.46, 0.02, 0.2, 'primary', { plan: false }),
      box(0, 0.19, 0.31, 0.46, 0.02, 0.2, 'primary', { plan: false }),
      box(0, 0.2, 0.17, 0.12, 0.002, 0.015, 'metal', { plan: false }),
      box(0, 0.2, 0.4, 0.12, 0.002, 0.015, 'metal', { plan: false }),
    ],
  },
  {
    id: 'wardrobe',
    name: 'Wardrobe',
    category: 'bedroom',
    width: 1.2,
    depth: 0.6,
    height: 2.1,
    tags: ['closet', 'cupboard', 'storage', 'armoire'],
    defaultColor: '#f5f5f4',
    parts: [
      box(0, -0.02, 0, 1.16, 0.54, 0.05, 'black', { plan: false }),
      box(0, -0.02, 0.05, 1.2, 0.56, 2.05, 'primary'),
      box(-0.299, 0.27, 0.06, 0.596, 0.02, 2.03, 'primary', { plan: false }),
      box(0.299, 0.27, 0.06, 0.596, 0.02, 2.03, 'primary', { plan: false }),
      box(-0.04, 0.285, 0.9, 0.015, 0.01, 0.3, 'metal', { plan: false }),
      box(0.04, 0.285, 0.9, 0.015, 0.01, 0.3, 'metal', { plan: false }),
    ],
  },
  {
    id: 'dresser',
    name: 'Dresser',
    category: 'bedroom',
    width: 1.2,
    depth: 0.5,
    height: 0.85,
    tags: ['chest of drawers', 'drawers', 'storage', 'commode'],
    defaultColor: '#d6c3a5',
    parts: [
      ...legs(1.2, 0.48, 0.03, 0.08, 0.05, 'darkWood', { y: -0.01 }),
      box(0, -0.01, 0.08, 1.2, 0.48, 0.77, 'primary'),
      ...[0.1, 0.355, 0.61].flatMap((z) =>
        [-0.298, 0.298].flatMap((x) => [
          box(x, 0.24, z, 0.592, 0.02, 0.24, 'primary', { plan: false }),
          box(x, 0.249, z + 0.11, 0.14, 0.002, 0.015, 'metal', { plan: false }),
        ]),
      ),
    ],
  },

  // ---- Kitchen ----
  {
    id: 'kitchen-cabinet',
    name: 'Base cabinet',
    category: 'kitchen',
    width: 0.6,
    depth: 0.6,
    height: 0.9,
    tags: ['cabinet', 'counter', 'worktop', 'cupboard'],
    defaultColor: '#f5f5f4',
    parts: kitchenBase(0.6),
  },
  {
    id: 'kitchen-sink',
    name: 'Sink cabinet',
    category: 'kitchen',
    width: 0.8,
    depth: 0.6,
    height: 1.15,
    tags: ['sink', 'basin', 'faucet', 'tap'],
    defaultColor: '#f5f5f4',
    parts: [
      ...kitchenBase(0.8),
      box(0, 0.02, 0.9, 0.52, 0.4, 0.004, 'chrome'),
      box(0, 0.02, 0.904, 0.46, 0.34, 0.002, 'metal'),
      cylinder(0, -0.22, 0.9, 0.04, 0.04, 0.25, 'chrome'),
      box(0, -0.15, 1.13, 0.025, 0.16, 0.02, 'chrome'),
    ],
  },
  {
    id: 'stove',
    name: 'Stove',
    category: 'kitchen',
    width: 0.6,
    depth: 0.62,
    height: 0.92,
    tags: ['oven', 'range', 'cooker', 'hob'],
    defaultColor: '#d4d4d8',
    parts: [
      box(0, -0.01, 0, 0.6, 0.6, 0.88, 'primary'),
      box(0, -0.01, 0.88, 0.6, 0.6, 0.02, 'black'),
      cylinder(-0.14, -0.14, 0.9, 0.18, 0.18, 0.02, 'metal'),
      cylinder(0.14, -0.14, 0.9, 0.14, 0.14, 0.02, 'metal'),
      cylinder(-0.14, 0.12, 0.9, 0.14, 0.14, 0.02, 'metal'),
      cylinder(0.14, 0.12, 0.9, 0.18, 0.18, 0.02, 'metal'),
      box(0, 0.295, 0.12, 0.54, 0.01, 0.5, 'black', { plan: false }),
      cylinder(0, 0.3, 0.65, 0.45, 0.02, 0.02, 'chrome', { axis: 'x', plan: false }),
    ],
  },
  {
    id: 'fridge',
    name: 'Refrigerator',
    category: 'kitchen',
    width: 0.7,
    depth: 0.7,
    height: 1.85,
    tags: ['fridge', 'freezer', 'refrigerator'],
    defaultColor: '#e5e7eb',
    parts: [
      box(0, -0.03, 0, 0.7, 0.64, 1.85, 'primary', { radius: 0.02 }),
      box(0, 0.3, 0.02, 0.69, 0.02, 1.18, 'primary', { plan: false }),
      box(0, 0.3, 1.22, 0.69, 0.02, 0.61, 'primary', { plan: false }),
      box(-0.3, 0.325, 0.75, 0.02, 0.03, 0.35, 'chrome', { plan: false }),
      box(-0.3, 0.325, 1.3, 0.02, 0.03, 0.25, 'chrome', { plan: false }),
    ],
  },
  {
    id: 'kitchen-island',
    name: 'Kitchen island',
    category: 'kitchen',
    width: 1.8,
    depth: 0.9,
    height: 0.92,
    tags: ['island', 'counter', 'breakfast bar', 'worktop'],
    defaultColor: '#475569',
    parts: [
      box(0, 0.09, 0, 1.7, 0.7, 0.88, 'primary'),
      ...[-0.56, 0, 0.56].map((x) =>
        box(x, 0.445, 0.04, 0.55, 0.01, 0.8, 'primary', { plan: false }),
      ),
      box(0, 0, 0.88, 1.8, 0.9, 0.04, 'counter'),
    ],
  },

  // ---- Dining ----
  {
    id: 'dining-table',
    name: 'Dining table',
    category: 'dining',
    width: 1.6,
    depth: 0.9,
    height: 0.75,
    tags: ['table', 'kitchen table'],
    defaultColor: '#a47551',
    parts: [
      box(0, 0, 0.72, 1.6, 0.9, 0.03, 'primary', { radius: 0.01 }),
      ...legs(1.6, 0.9, 0.06, 0.72, 0.06, 'primary'),
      box(0, 0, 0.64, 1.4, 0.7, 0.08, 'primary', { plan: false }),
    ],
  },
  {
    id: 'round-table',
    name: 'Round table',
    category: 'dining',
    width: 1,
    depth: 1,
    height: 0.75,
    tags: ['table', 'bistro', 'circular'],
    defaultColor: '#e7e5e4',
    parts: [
      cylinder(0, 0, 0.72, 1, 1, 0.03, 'primary'),
      cylinder(0, 0, 0.05, 0.1, 0.1, 0.67, 'black', { plan: false }),
      cylinder(0, 0, 0, 0.5, 0.5, 0.05, 'black', { plan: false }),
    ],
  },
  {
    id: 'dining-chair',
    name: 'Dining chair',
    category: 'dining',
    width: 0.45,
    depth: 0.52,
    height: 0.9,
    tags: ['chair', 'seat', 'seating'],
    defaultColor: '#9ca3af',
    parts: [
      ...legs(0.45, 0.45, 0.02, 0.43, 0.04, 'wood', { y: 0.035 }),
      box(0, 0.035, 0.43, 0.45, 0.45, 0.05, 'primary', { radius: 0.02 }),
      box(0, -0.23, 0.48, 0.42, 0.04, 0.42, 'wood'),
      box(-0.19, -0.23, 0.0, 0.04, 0.04, 0.48, 'wood', { plan: false }),
      box(0.19, -0.23, 0.0, 0.04, 0.04, 0.48, 'wood', { plan: false }),
    ],
  },
  {
    id: 'bar-stool',
    name: 'Bar stool',
    category: 'dining',
    width: 0.4,
    depth: 0.4,
    height: 0.76,
    tags: ['stool', 'counter stool', 'seat'],
    defaultColor: '#7c4a2d',
    parts: [
      cylinder(0, 0, 0, 0.4, 0.4, 0.03, 'chrome', { plan: false }),
      cylinder(0, 0, 0.03, 0.05, 0.05, 0.67, 'chrome', { plan: false }),
      cylinder(0, 0, 0.28, 0.3, 0.3, 0.02, 'chrome', { plan: false }),
      cylinder(0, 0, 0.7, 0.38, 0.38, 0.06, 'primary'),
    ],
  },

  // ---- Bathroom ----
  {
    id: 'toilet',
    name: 'Toilet',
    category: 'bathroom',
    width: 0.38,
    depth: 0.68,
    height: 0.78,
    tags: ['wc', 'lavatory', 'loo'],
    defaultColor: '#ffffff',
    parts: [
      cylinder(0, -0.02, 0, 0.22, 0.3, 0.3, 'ceramic', { plan: false }),
      cylinder(0, 0.05, 0.28, 0.36, 0.48, 0.12, 'ceramic'),
      cylinder(0, 0.05, 0.4, 0.37, 0.49, 0.02, 'primary'),
      box(0, -0.26, 0.38, 0.38, 0.16, 0.4, 'ceramic', { radius: 0.02 }),
    ],
  },
  {
    id: 'bathtub',
    name: 'Bathtub',
    category: 'bathroom',
    width: 1.7,
    depth: 0.75,
    height: 0.58,
    tags: ['bath', 'tub'],
    defaultColor: '#fafafa',
    parts: [
      box(0, 0, 0, 1.7, 0.75, 0.1, 'primary', { plan: false }),
      box(0, 0, 0.1, 1.56, 0.61, 0.002, 'ceramic', { color: '#e6f0f4' }),
      box(0, -0.34, 0.1, 1.7, 0.07, 0.48, 'primary'),
      box(0, 0.34, 0.1, 1.7, 0.07, 0.48, 'primary'),
      box(-0.815, 0, 0.1, 0.07, 0.61, 0.48, 'primary'),
      box(0.815, 0, 0.1, 0.07, 0.61, 0.48, 'primary'),
      cylinder(-0.7, 0, 0.102, 0.05, 0.05, 0.002, 'chrome'),
    ],
  },
  {
    id: 'shower',
    name: 'Shower',
    category: 'bathroom',
    width: 0.9,
    depth: 0.9,
    height: 2,
    tags: ['shower cabin', 'enclosure', 'tray'],
    defaultColor: '#f5f5f4',
    parts: [
      box(0, 0, 0, 0.9, 0.9, 0.06, 'primary'),
      cylinder(0, 0, 0.06, 0.08, 0.08, 0.002, 'chrome'),
      box(0, 0.44, 0.06, 0.9, 0.01, 1.94, 'glass'),
      box(0.44, 0, 0.06, 0.01, 0.88, 1.94, 'glass'),
      cylinder(-0.3, -0.3, 1.9, 0.18, 0.18, 0.02, 'chrome', { plan: false }),
      box(-0.375, -0.375, 1.92, 0.05, 0.05, 0.02, 'chrome', { plan: false }),
    ],
  },
  {
    id: 'vanity',
    name: 'Vanity',
    category: 'bathroom',
    width: 0.8,
    depth: 0.48,
    height: 1.8,
    tags: ['basin', 'sink', 'washbasin', 'mirror'],
    defaultColor: '#8b6b4a',
    parts: [
      box(0, -0.01, 0.2, 0.8, 0.46, 0.6, 'primary'),
      box(0, 0, 0.8, 0.8, 0.48, 0.02, 'ceramic'),
      cylinder(0, 0.04, 0.82, 0.42, 0.32, 0.12, 'ceramic'),
      cylinder(0, -0.16, 0.82, 0.03, 0.03, 0.2, 'chrome'),
      box(0, -0.11, 1, 0.02, 0.1, 0.02, 'chrome'),
      box(0, -0.23, 1.1, 0.7, 0.02, 0.7, 'mirror', { plan: false }),
    ],
  },
  {
    id: 'washing-machine',
    name: 'Washing machine',
    category: 'bathroom',
    width: 0.6,
    depth: 0.6,
    height: 0.85,
    tags: ['washer', 'laundry', 'dryer'],
    defaultColor: '#fafafa',
    parts: [
      box(0, 0, 0, 0.6, 0.6, 0.85, 'primary', { radius: 0.015 }),
      cylinder(0, 0.295, 0.22, 0.36, 0.01, 0.36, 'chrome', { axis: 'y', plan: false }),
      cylinder(0, 0.298, 0.25, 0.3, 0.004, 0.3, 'glass', { axis: 'y', plan: false }),
      box(0, 0.296, 0.74, 0.56, 0.008, 0.08, 'black', { plan: false }),
    ],
  },

  // ---- Office ----
  {
    id: 'desk',
    name: 'Desk',
    category: 'office',
    width: 1.4,
    depth: 0.7,
    height: 0.75,
    tags: ['table', 'workstation', 'study'],
    defaultColor: '#d6c3a5',
    parts: [
      box(0, 0, 0.72, 1.4, 0.7, 0.03, 'primary'),
      ...legs(1.4, 0.7, 0.04, 0.72, 0.04, 'metal'),
      box(0, -0.3, 0.4, 1.24, 0.02, 0.3, 'metal', { plan: false }),
    ],
  },
  {
    id: 'office-chair',
    name: 'Office chair',
    category: 'office',
    width: 0.62,
    depth: 0.62,
    height: 1.05,
    tags: ['chair', 'desk chair', 'swivel'],
    defaultColor: '#334155',
    parts: [
      cylinder(0, 0, 0, 0.62, 0.62, 0.04, 'black', { plan: false }),
      cylinder(0, 0, 0.04, 0.05, 0.05, 0.38, 'chrome', { plan: false }),
      box(-0.27, 0.03, 0.5, 0.03, 0.04, 0.1, 'black', { plan: false }),
      box(0.27, 0.03, 0.5, 0.03, 0.04, 0.1, 'black', { plan: false }),
      box(0, 0.03, 0.42, 0.5, 0.5, 0.08, 'primary', { radius: 0.03 }),
      box(-0.27, 0.03, 0.6, 0.05, 0.3, 0.03, 'black'),
      box(0.27, 0.03, 0.6, 0.05, 0.3, 0.03, 'black'),
      box(0, -0.24, 0.55, 0.46, 0.07, 0.5, 'primary', { radius: 0.03 }),
    ],
  },

  // ---- Decor & lighting ----
  {
    id: 'rug',
    name: 'Rug',
    category: 'decor',
    width: 2,
    depth: 1.4,
    height: 0.012,
    tags: ['carpet', 'mat'],
    defaultColor: '#9a8c7a',
    flat: true,
    parts: [
      box(0, 0, 0, 2, 1.4, 0.01, 'primary'),
      box(0, 0, 0.01, 1.8, 1.2, 0.002, 'cushion', { color: '#e7e1d6' }),
    ],
  },
  {
    id: 'floor-lamp',
    name: 'Floor lamp',
    category: 'decor',
    width: 0.4,
    depth: 0.4,
    height: 1.6,
    tags: ['lamp', 'light', 'standing lamp'],
    defaultColor: '#262626',
    light: { x: 0, y: 0, z: 1.42 },
    parts: [
      cylinder(0, 0, 0, 0.3, 0.3, 0.03, 'primary'),
      cylinder(0, 0, 0.03, 0.03, 0.03, 1.27, 'primary', { plan: false }),
      cylinder(0, 0, 1.3, 0.4, 0.4, 0.3, 'lampshade', { taper: 0.7 }),
    ],
  },
  {
    id: 'plant',
    name: 'Plant',
    category: 'decor',
    width: 0.5,
    depth: 0.5,
    height: 1.1,
    tags: ['pot', 'houseplant', 'greenery', 'tree'],
    defaultColor: '#e7e5e4',
    parts: [
      cylinder(0, 0, 0, 0.32, 0.32, 0.34, 'primary', { taper: 1.2 }),
      cylinder(0, 0, 0.32, 0.36, 0.36, 0.02, 'soil', { plan: false }),
      cylinder(0, 0, 0.34, 0.03, 0.03, 0.3, 'darkWood', { plan: false }),
      sphere(0, 0, 0.55, 0.5, 0.5, 'leaf'),
      sphere(0.08, -0.05, 0.72, 0.32, 0.3, 'leaf'),
      sphere(-0.06, 0.05, 0.78, 0.36, 0.32, 'leaf'),
    ],
  },
  // ---- Stairs ----
  {
    // One storey (2.7 m) in 15 risers of 0.18 m and 0.25 m treads; the
    // bottom step is at the front (+y). Change the height for taller storeys.
    id: 'stairs-straight',
    name: 'Straight staircase',
    category: 'stairs',
    width: 1,
    depth: 3.75,
    height: 2.7,
    tags: ['stairs', 'staircase', 'steps', 'upstairs', 'floor'],
    defaultColor: '#c8a27a',
    parts: Array.from({ length: 15 }, (_, step) =>
      box(0, 1.75 - step * 0.25, 0, 1, 0.25, (step + 1) * 0.18, 'primary'),
    ),
  },
]
