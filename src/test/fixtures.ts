import {
  createEmptyProjectData,
  FIRST_FLOOR_ID,
  planOf,
  singleFloorData,
} from '@/lib/projects/factory'
import type { Boundary, PlanData, Project } from '@/types/project'

const MINUTE = 60 * 1000

export function makeProject(overrides: Partial<Project> = {}): Project {
  return {
    id: 'project-1',
    ownerId: 'owner-1',
    title: 'Beach house',
    thumbnailUrl: null,
    isPublic: false,
    createdAt: new Date(Date.now() - 60 * MINUTE),
    updatedAt: new Date(Date.now() - 5 * MINUTE),
    data: createEmptyProjectData('m'),
    ...overrides,
  }
}

/** A home size, so the editor doesn't ask for one when the project opens. */
export const SAMPLE_BOUNDARY: Boundary = { x: 0, y: 0, width: 12, depth: 9 }

/** An empty project that already has a home size (the editor opens straight to the plan). */
export function makeSizedProject(overrides: Partial<Project> = {}): Project {
  return makeProject({
    data: { ...createEmptyProjectData('m'), boundary: SAMPLE_BOUNDARY },
    ...overrides,
  })
}

/** One floor's plan (as the editor and the plan renderers see it). */
export function makePlan(patch: Partial<PlanData> = {}): PlanData {
  return planOf(singleFloorData(patch), FIRST_FLOOR_ID)
}

/** Index into a query result, failing the test clearly if the item is missing. */
export function nth<T>(items: readonly T[], index: number): T {
  const item = items[index]
  if (item === undefined) throw new Error(`Expected an item at index ${index}`)
  return item
}
