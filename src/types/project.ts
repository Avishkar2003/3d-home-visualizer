import type * as z from 'zod/mini'
import type {
  boundarySchema,
  costSettingsSchema,
  doorSchema,
  floorSchema,
  furnitureScaleSchema,
  furnitureSchema,
  projectDataSchema,
  roomSchema,
  underlaySchema,
  unitSchema,
  wallSchema,
  windowSchema,
} from '@/lib/projects/schema'

/** Data model types, inferred from the runtime schemas in `@/lib/projects/schema`. */

export type Unit = z.infer<typeof unitSchema>
export type Wall = z.infer<typeof wallSchema>
export type Room = z.infer<typeof roomSchema>
export type Door = z.infer<typeof doorSchema>
export type DoorType = Door['type']
export type DoorHinge = Door['hinge']
export type DoorSide = Door['side']
export type WindowOpening = z.infer<typeof windowSchema>
export type FurnitureScale = z.infer<typeof furnitureScaleSchema>
export type FurnitureItem = z.infer<typeof furnitureSchema>
export type Boundary = z.infer<typeof boundarySchema>
export type Underlay = z.infer<typeof underlaySchema>
export type Floor = z.infer<typeof floorSchema>
export type CostSettings = z.infer<typeof costSettingsSchema>
/** A whole project: shared settings and its floors (bottom to top). This is what's saved. */
export type ProjectData = z.output<typeof projectDataSchema>

/**
 * One floor's plan as the editor works on it, together with the settings all
 * floors share (unit, home size).
 */
export interface PlanData extends Omit<Floor, 'id' | 'name'> {
  unit: Unit
  boundary: Boundary | null
}

/** A project as used by the app (Firestore timestamps converted to Dates). */
export interface Project {
  id: string
  ownerId: string
  title: string
  thumbnailUrl: string | null
  isPublic: boolean
  createdAt: Date
  updatedAt: Date
  data: ProjectData
}
