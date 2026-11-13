import type { EditorState } from '@/features/editor/store/editorStore'
import type { Door, Floor, FurnitureItem, Room, Wall, WindowOpening } from '@/types/project'

export type SelectedObject =
  | { kind: 'wall'; item: Wall }
  | { kind: 'door'; item: Door }
  | { kind: 'window'; item: WindowOpening }
  | { kind: 'room'; item: Room }
  | { kind: 'furniture'; item: FurnitureItem }

/** The selected object when exactly one is selected. */
export function selectSingleSelection(state: EditorState): SelectedObject | null {
  if (state.selection.length !== 1) return null
  const id = state.selection[0]
  const { walls, doors, windows, rooms, furniture } = state.data
  const wall = walls.find((w) => w.id === id)
  if (wall) return { kind: 'wall', item: wall }
  const door = doors.find((d) => d.id === id)
  if (door) return { kind: 'door', item: door }
  const win = windows.find((w) => w.id === id)
  if (win) return { kind: 'window', item: win }
  const room = rooms.find((r) => r.id === id)
  if (room) return { kind: 'room', item: room }
  const item = furniture.find((f) => f.id === id)
  if (item) return { kind: 'furniture', item }
  return null
}

/** The wall whose endpoint handles should show (exactly one wall selected). */
export function selectHandleWallId(state: EditorState): string | null {
  const single = selectSingleSelection(state)
  return single?.kind === 'wall' ? single.item.id : null
}

/** The furniture item whose resize/rotate handles should show (exactly one item selected). */
export function selectHandleFurnitureId(state: EditorState): string | null {
  if (state.selection.length !== 1) return null
  const id = state.selection[0]
  return state.data.furniture.some((f) => f.id === id) ? (id ?? null) : null
}

/** Whether any selected object can be rotated (walls or furniture). */
export function selectCanRotate(state: EditorState): boolean {
  if (state.selection.length === 0) return false
  const selected = new Set(state.selection)
  return (
    state.data.furniture.some((f) => selected.has(f.id)) ||
    state.data.walls.some((w) => selected.has(w.id))
  )
}

export const selectCanUndo = (state: EditorState) => state.past.length > 0 && !state.gestureBase
export const selectCanRedo = (state: EditorState) => state.future.length > 0 && !state.gestureBase

export type SaveStatus = 'saved' | 'unsaved' | 'saving' | 'error'

export function selectSaveStatus(state: EditorState): SaveStatus {
  if (state.saveState === 'error') return 'error'
  if (state.saveState === 'saving') return 'saving'
  return state.revision === state.savedRevision ? 'saved' : 'unsaved'
}

/** The floor under the one being edited (shown faintly in 2D), if any. */
export function selectFloorBelow(state: EditorState): Floor | null {
  const { floors } = state.document
  const index = floors.findIndex((f) => f.id === state.floorId)
  return index > 0 ? (floors[index - 1] ?? null) : null
}
