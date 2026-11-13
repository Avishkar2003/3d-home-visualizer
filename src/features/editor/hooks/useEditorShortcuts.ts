import { useEffect } from 'react'
import { ZOOM_STEP } from '@/features/editor/constants'
import type { EditorStoreApi } from '@/features/editor/store/editorStore'
import { EDITOR_TOOLS } from '@/features/editor/tools'
import { isTypingTarget } from '@/lib/dom'

const ARROWS: Record<string, { x: number; y: number }> = {
  ArrowLeft: { x: -1, y: 0 },
  ArrowRight: { x: 1, y: 0 },
  ArrowUp: { x: 0, y: -1 },
  ArrowDown: { x: 0, y: 1 },
}

function dialogIsOpen(): boolean {
  return document.querySelector('[role="dialog"][data-state="open"], [role="alertdialog"]') !== null
}

/**
 * Handles a keydown for the editor. Exported for tests. In the 3D view only
 * object commands apply (no drawing tools or 2D zoom); in walkthrough mode the
 * keyboard drives the camera, so nothing here applies.
 */
export function handleEditorShortcut(api: EditorStoreApi, event: KeyboardEvent): void {
  if (event.defaultPrevented || isTypingTarget(event.target) || dialogIsOpen()) return
  const state = api.getState()
  if (state.viewMode === 'walk') return
  const in2d = state.viewMode === '2d'
  const mod = event.metaKey || event.ctrlKey
  const key = event.key.toLowerCase()

  if (mod) {
    if (key === 'z') {
      event.preventDefault()
      if (event.shiftKey) state.redo()
      else state.undo()
    } else if (key === 'y') {
      event.preventDefault()
      state.redo()
    } else if (key === 'd') {
      event.preventDefault() // browser bookmark
      state.duplicateSelection()
    } else if (key === 'a') {
      event.preventDefault()
      state.selectAll()
    }
    return
  }
  if (event.altKey) return

  if (key === 'delete' || key === 'backspace') {
    if (state.selection.length > 0) {
      event.preventDefault()
      state.deleteSelection()
    }
    return
  }
  if (key === 'escape') {
    if (state.draft) state.finishWall()
    else if (state.measurement) state.setMeasurement(null)
    else if (state.selection.length > 0) state.clearSelection()
    else if (state.tool !== 'select') state.setTool('select')
    return
  }
  if (key === 'enter') {
    if (state.draft) state.finishWall()
    return
  }
  if (key === 'q' || key === 'e') {
    if (state.selection.length === 0) return
    event.preventDefault()
    const step = event.shiftKey ? 15 : 90
    state.rotateSelection(key === 'q' ? -step : step)
    return
  }
  if (key === 'f') {
    if (state.selection.length === 0) return
    state.flipSelectedDoors(event.shiftKey ? 'hinge' : 'side')
    return
  }
  if (key === 'pageup' || key === 'pagedown') {
    // Floors are stored bottom to top: Page Up goes to the floor above.
    const { floors } = state.document
    const index = floors.findIndex((f) => f.id === state.floorId)
    const next = floors[index + (key === 'pageup' ? 1 : -1)]
    event.preventDefault()
    if (next) state.setActiveFloor(next.id)
    return
  }

  const arrow = ARROWS[event.key]
  if (arrow) {
    if (state.selection.length === 0) return
    event.preventDefault()
    const step = state.settings.gridSize * (event.shiftKey ? 10 : 1)
    state.nudgeSelection({ x: arrow.x * step, y: arrow.y * step })
    return
  }

  if (!in2d) return
  if (key === '+' || key === '=') state.zoomBy(ZOOM_STEP)
  else if (key === '-' || key === '_') state.zoomBy(1 / ZOOM_STEP)
  else if (key === '0') state.fitView()
  else {
    const tool = EDITOR_TOOLS.find((item) => item.shortcut.toLowerCase() === key)
    if (tool) state.setTool(tool.id)
  }
}

/** Global editor keyboard shortcuts (ignored while typing or when a dialog is open). */
export function useEditorShortcuts(api: EditorStoreApi): void {
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      handleEditorShortcut(api, event)
    }
    window.addEventListener('keydown', onKeyDown)
    return () => {
      window.removeEventListener('keydown', onKeyDown)
    }
  }, [api])
}
