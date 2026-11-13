import type * as z from 'zod/mini'
import type {
  boundarySchema,
  doorSchema,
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
export type ProjectData = z.infer<typeof projectDataSchema>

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
