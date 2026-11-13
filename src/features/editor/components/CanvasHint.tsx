import { useShallow } from 'zustand/react/shallow'
import { useEditorStore } from '@/features/editor/store/context'
import type { EditorState } from '@/features/editor/store/editorStore'

function hintFor(
  state: Pick<EditorState, 'tool' | 'draft' | 'measurement'> & { wallCount: number },
): string {
  switch (state.tool) {
    case 'select':
      return state.wallCount === 0
        ? 'Press W or pick the Wall tool to start drawing'
        : 'Click to select · Drag to move · Shift+click to add · Drag empty space to box-select · Double-click a room to name it'
    case 'wall':
      return state.draft
        ? 'Click to add a corner · Click the start point to close · Double-click, Enter or Esc to finish · Shift for 15° angles'
        : 'Click to start a wall'
    case 'door':
      return 'Click a wall to place a door'
    case 'window':
      return 'Click a wall to place a window'
    case 'room':
      return 'Click inside a closed room to name it'
    case 'measure':
      return state.measurement && !state.measurement.b
        ? 'Click to set the end point'
        : 'Click two points to measure · Esc to clear'
  }
}

/** Contextual instructions at the bottom of the canvas. */
export function CanvasHint() {
  const state = useEditorStore(
    useShallow((s) => ({
      tool: s.tool,
      draft: s.draft,
      measurement: s.measurement,
      wallCount: s.data.walls.length,
    })),
  )

  return (
    <p
      id="canvas-hint"
      className="pointer-events-none absolute bottom-3 left-1/2 max-w-[90%] -translate-x-1/2 truncate rounded-full border bg-card/90 px-3 py-1 text-xs text-muted-foreground shadow-sm backdrop-blur"
    >
      {hintFor(state)}
    </p>
  )
}
