import * as z from 'zod/mini'
import type { Project } from '@/types/project'

/**
 * Runtime schemas for the project data model (spec §4). These are the single
 * source of truth: the TypeScript types in `@/types/project` are inferred from
 * them. With no server to enforce rules, the repository validates every write
 * against them and every record it reads back from browser storage.
 */

export const PROJECT_TITLE_MAX_LENGTH = 100
export const UNITS = ['m', 'ft'] as const
export const DOOR_TYPES = ['single', 'double', 'sliding'] as const
/** Which end of the opening the door is hinged at (towards the wall's start or end point). */
export const DOOR_HINGES = ['start', 'end'] as const
/** Which face of the wall the door swings towards: the wall's left-hand normal or the opposite. */
export const DOOR_SIDES = ['left', 'right'] as const
/** Thumbnails are stored inline as data URLs; this caps a record's size. */
export const THUMBNAIL_MAX_LENGTH = 400_000
/** Imported floor plan images are stored inline too (downscaled and compressed on import). */
export const UNDERLAY_MAX_LENGTH = 6_000_000

const id = z.string().check(z.minLength(1))
/** zod rejects NaN and ±Infinity for numbers by default. */
const coordinate = z.number()
const positive = z.number().check(z.positive())
const nonNegative = z.number().check(z.nonnegative())
const color = z.string().check(z.regex(/^#[0-9a-f]{6}$/i))
const texture = z.nullable(z.string())

export const unitSchema = z.enum(UNITS)

export const wallSchema = z.object({
  id,
  x1: coordinate,
  y1: coordinate,
  x2: coordinate,
  y2: coordinate,
  thickness: positive,
  height: positive,
  color,
  texture,
})

export const roomSchema = z.object({
  id,
  label: z.string(),
  wallIds: z.array(id),
  floorTexture: texture,
  floorColor: color,
  area: nonNegative,
})

export const doorSchema = z.object({
  id,
  wallId: id,
  offset: nonNegative,
  width: positive,
  type: z.enum(DOOR_TYPES),
  // Added in Phase 3; older records get the original orientation.
  hinge: z._default(z.enum(DOOR_HINGES), 'start'),
  side: z._default(z.enum(DOOR_SIDES), 'left'),
})

export const windowSchema = z.object({
  id,
  wallId: id,
  offset: nonNegative,
  width: positive,
  height: positive,
  sillHeight: nonNegative,
})

/** Size relative to the catalog item: x = width, y = depth (plan), z = height. */
export const furnitureScaleSchema = z.object({ x: positive, y: positive, z: positive })

export const furnitureSchema = z.object({
  id,
  /** Catalog item ID (see features/editor/catalog). */
  itemId: id,
  /** Centre of the item on the plan, meters. */
  x: coordinate,
  y: coordinate,
  /** Degrees, clockwise on the plan. */
  rotation: coordinate,
  scale: furnitureScaleSchema,
  /** Overrides the item's main colour; null = catalog default. */
  color: z.nullable(color),
  texture,
})

/** The home's outer size on the plan (top-left corner and size, meters). Drawing stays inside it. */
export const boundarySchema = z.object({
  x: coordinate,
  y: coordinate,
  width: positive,
  depth: positive,
})

/** An imported floor plan image shown under the plan for tracing (meters). */
export const underlaySchema = z.object({
  src: z.string().check(z.startsWith('data:image/'), z.maxLength(UNDERLAY_MAX_LENGTH)),
  x: coordinate,
  y: coordinate,
  width: positive,
  height: positive,
  opacity: z.number().check(z.gte(0), z.lte(1)),
  visible: z.boolean(),
})

export const FLOOR_NAME_MAX_LENGTH = 40

/** One storey: its own walls, rooms, openings, furniture and tracing image. Listed bottom to top. */
export const floorSchema = z.object({
  id,
  name: z.string().check(z.maxLength(FLOOR_NAME_MAX_LENGTH)),
  walls: z.array(wallSchema),
  rooms: z.array(roomSchema),
  doors: z.array(doorSchema),
  windows: z.array(windowSchema),
  furniture: z.array(furnitureSchema),
  underlay: z._default(z.nullable(underlaySchema), null),
})

/**
 * Prices for the cost estimate. `rates` holds only the prices the user changed
 * (keyed by rate ID, see features/editor/costs); the rest use the defaults.
 */
export const costSettingsSchema = z.object({
  currency: z.string().check(z.regex(/^[A-Z]{3}$/)),
  rates: z.record(z.string(), nonNegative),
  /** Added on top of the total, percent. */
  contingency: z.number().check(z.gte(0), z.lte(100)),
})

const LEGACY_FLOOR_ID = 'ground'

/**
 * Plans saved before multi-floor support kept one floor's walls etc. at the
 * top level; they become the ground floor.
 */
function migrateLegacyData(raw: unknown): unknown {
  if (typeof raw !== 'object' || raw === null || 'floors' in raw) return raw
  const { unit, boundary, costs, walls, rooms, doors, windows, furniture, underlay } =
    raw as Record<string, unknown>
  return {
    unit,
    boundary,
    costs,
    floors: [
      {
        id: LEGACY_FLOOR_ID,
        name: 'Ground floor',
        walls,
        rooms,
        doors,
        windows,
        furniture,
        underlay,
      },
    ],
  }
}

export const projectDataSchema = z.pipe(
  z.transform(migrateLegacyData),
  z.object({
    unit: unitSchema,
    // Shared by all floors.
    boundary: z._default(z.nullable(boundarySchema), null),
    floors: z.array(floorSchema).check(z.minLength(1)),
    costs: z._default(z.nullable(costSettingsSchema), null),
  }),
)

/** User-entered project name (trimmed). */
export const projectTitleSchema = z
  .string()
  .check(
    z.trim(),
    z.minLength(1, 'Enter a project name'),
    z.maxLength(PROJECT_TITLE_MAX_LENGTH, `Use at most ${PROJECT_TITLE_MAX_LENGTH} characters`),
  )

/** An inline image (data URL) of the plan, generated on save. */
export const thumbnailSchema = z
  .string()
  .check(z.startsWith('data:image/'), z.maxLength(THUMBNAIL_MAX_LENGTH))

/** A project as stored in IndexedDB (Dates are stored natively). */
export const projectRecordSchema = z.object({
  id,
  ownerId: id,
  title: z.string(),
  thumbnailUrl: z._default(z.nullable(thumbnailSchema), null),
  isPublic: z.boolean(),
  createdAt: z.date(),
  updatedAt: z.date(),
  data: projectDataSchema,
})

/** Validates a stored record. Returns `null` if it is malformed. */
export function parseProject(raw: unknown): Project | null {
  const result = projectRecordSchema.safeParse(raw)
  return result.success ? result.data : null
}
