import { createContext, useContext } from 'react'
import type { ThreeEvent } from '@react-three/fiber'
import { useEditorStoreApi } from '@/features/editor/store/context'

/** Pointer travel (px) beyond which a click was really a camera drag. */
const CLICK_SLOP_PX = 5

/** The floor whose objects are rendered below this point of the 3D scene. */
export const FloorPickContext = createContext<string | null>(null)

/**
 * Click handler factory for 3D objects: selects the clicked object (Shift adds
 * to the selection), ignoring clicks that ended a camera drag. Clicking
 * something on another floor switches to that floor first.
 */
export function usePick() {
  const api = useEditorStoreApi()
  const floorId = useContext(FloorPickContext)
  return (event: ThreeEvent<MouseEvent>, id: string | null) => {
    if (event.delta > CLICK_SLOP_PX || !id) return
    event.stopPropagation()
    const state = api.getState()
    if (floorId && floorId !== state.floorId) {
      state.setActiveFloor(floorId)
      api.getState().setSelection([id])
      return
    }
    if (event.nativeEvent.shiftKey) state.toggleSelection(id)
    else state.setSelection([id])
  }
}
