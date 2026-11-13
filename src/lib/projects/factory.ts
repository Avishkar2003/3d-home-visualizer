import { PROJECT_TITLE_MAX_LENGTH } from '@/lib/projects/schema'
import type { ProjectData, Unit } from '@/types/project'

export const DEFAULT_PROJECT_TITLE = 'Untitled project'

export function createEmptyProjectData(unit: Unit = 'm'): ProjectData {
  return {
    unit,
    walls: [],
    rooms: [],
    doors: [],
    windows: [],
    furniture: [],
    boundary: null,
    underlay: null,
  }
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
