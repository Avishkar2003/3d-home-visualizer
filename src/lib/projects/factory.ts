import { PROJECT_TITLE_MAX_LENGTH } from '@/lib/projects/schema'
import type { Floor, PlanData, ProjectData, Unit } from '@/types/project'

export const DEFAULT_PROJECT_TITLE = 'Untitled project'
/** ID of the first floor of a new project (floor IDs only need to be unique within a project). */
export const FIRST_FLOOR_ID = 'ground'

const FLOOR_NAMES = ['Ground floor', 'First floor', 'Second floor', 'Third floor']

/** The usual name for the floor at `index` (0 = ground floor). */
export function defaultFloorName(index: number): string {
  return FLOOR_NAMES[index] ?? `Floor ${String(index)}`
}

export function emptyFloor(id: string, name: string): Floor {
  return { id, name, walls: [], rooms: [], doors: [], windows: [], furniture: [], underlay: null }
}

export function createEmptyProjectData(unit: Unit = 'm'): ProjectData {
  return {
    unit,
    boundary: null,
    floors: [emptyFloor(FIRST_FLOOR_ID, defaultFloorName(0))],
    costs: null,
  }
}

/** A one-floor project from a floor plan (e.g. in tests or when importing). */
export function singleFloorData(plan: Partial<PlanData> = {}): ProjectData {
  const { unit = 'm', boundary = null, ...floor } = plan
  return {
    ...createEmptyProjectData(unit),
    boundary,
    floors: [{ ...emptyFloor(FIRST_FLOOR_ID, defaultFloorName(0)), ...floor }],
  }
}

/** The floor with this ID, or the first floor. */
export function floorOf(data: ProjectData, floorId: string): Floor {
  return data.floors.find((f) => f.id === floorId) ?? (data.floors[0] as Floor)
}

/** One floor's plan, with the settings all floors share. */
export function planOf(data: ProjectData, floorId: string): PlanData {
  const { id: _id, name: _name, ...floor } = floorOf(data, floorId)
  return { unit: data.unit, boundary: data.boundary, ...floor }
}

/** Writes a floor's plan back into the project; returns `data` itself when nothing changed. */
export function withPlan(data: ProjectData, floorId: string, plan: PlanData): ProjectData {
  const index = data.floors.findIndex((f) => f.id === floorId)
  const floor = data.floors[index]
  if (!floor) return data
  const keys = ['walls', 'rooms', 'doors', 'windows', 'furniture', 'underlay'] as const
  const floorChanged = keys.some((key) => floor[key] !== plan[key])
  if (!floorChanged && data.unit === plan.unit && data.boundary === plan.boundary) return data
  const floors = floorChanged ? [...data.floors] : data.floors
  if (floorChanged) {
    floors[index] = {
      ...floor,
      walls: plan.walls,
      rooms: plan.rooms,
      doors: plan.doors,
      windows: plan.windows,
      furniture: plan.furniture,
      underlay: plan.underlay,
    }
  }
  return { ...data, unit: plan.unit, boundary: plan.boundary, floors }
}

/**
 * Truncates without splitting surrogate pairs (emoji), keeping the UTF-16
 * length (what validation counts) within `maxLength`.
 */
export function truncateText(text: string, maxLength: number): string {
  let result = ''
  for (const char of text) {
    if (result.length + char.length > maxLength) break
    result += char
  }
  return result
}

/** "Kitchen" → "Copy of Kitchen", kept within the title length limit. */
export function duplicateTitle(title: string): string {
  const base = title.trim() || DEFAULT_PROJECT_TITLE
  return truncateText(`Copy of ${base}`, PROJECT_TITLE_MAX_LENGTH).trimEnd()
}
