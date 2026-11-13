/**
 * Drag-and-drop of catalog items from the library onto the plan. The item ID
 * travels in the DataTransfer under this type; browsers hide DataTransfer
 * contents during `dragover`, so the current item is also kept here for the
 * drop preview.
 */
export const FURNITURE_DRAG_TYPE = 'application/x-spaceplanner-item'

let dragged: string | null = null

export function setDraggedCatalogItem(itemId: string | null): void {
  dragged = itemId
}

export function getDraggedCatalogItem(): string | null {
  return dragged
}
