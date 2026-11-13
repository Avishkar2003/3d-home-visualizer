/**
 * Furniture catalog types. Each item is described once as a list of simple
 * parts; that description produces the item's 3D model (GLB files in
 * public/models are generated from it, see scripts/generate-models.mjs), its
 * top-down 2D plan symbol and its library icon.
 */

export const CATALOG_CATEGORIES = [
  { id: 'living', label: 'Living room' },
  { id: 'bedroom', label: 'Bedroom' },
  { id: 'kitchen', label: 'Kitchen' },
  { id: 'dining', label: 'Dining' },
  { id: 'bathroom', label: 'Bathroom' },
  { id: 'office', label: 'Office' },
  { id: 'decor', label: 'Decor & lighting' },
  { id: 'stairs', label: 'Stairs' },
] as const

export type CatalogCategoryId = (typeof CATALOG_CATEGORIES)[number]['id']

/**
 * Named materials. `primary` takes the item's colour (and texture) chosen in
 * the properties panel; every other slot keeps its own look.
 */
export type MaterialSlot =
  | 'primary'
  | 'wood'
  | 'darkWood'
  | 'metal'
  | 'chrome'
  | 'white'
  | 'black'
  | 'ceramic'
  | 'glass'
  | 'mirror'
  | 'cushion'
  | 'leaf'
  | 'soil'
  | 'lampshade'
  | 'counter'
  | 'screen'
  | 'book'

export interface FurniturePart {
  shape: 'box' | 'cylinder' | 'sphere'
  /** Centre on the plan, meters from the item centre. +y is the item's front. */
  x: number
  y: number
  /** Bottom of the part above the floor, meters. */
  z: number
  /** Size along plan x, plan y and height. Cylinders/spheres are elliptical when w ≠ d. */
  w: number
  d: number
  h: number
  slot: MaterialSlot
  /** Overrides the slot's colour for this part (e.g. book spines). */
  color?: string
  /** Rounded box corner radius, meters. */
  radius?: number
  /** Cylinder: top size relative to the bottom (lamp shades, pots). */
  taper?: number
  /** Cylinder lying along plan x or y instead of standing upright. */
  axis?: 'x' | 'y'
  /** Draw in the 2D plan symbol (default true). Hidden parts are covered from above. */
  plan?: boolean
}

export interface CatalogItem {
  id: string
  name: string
  category: CatalogCategoryId
  /** Default size, meters: plan x, plan y, height. */
  width: number
  depth: number
  height: number
  tags: readonly string[]
  /** Colour of the `primary` parts unless the user picks one. */
  defaultColor: string
  /** Lies flat on the floor under other furniture (rugs). */
  flat?: boolean
  /** Lamps: where the bulb is (item-local, meters). Lit at night in 3D. */
  light?: { x: number; y: number; z: number }
  parts: readonly FurniturePart[]
}
