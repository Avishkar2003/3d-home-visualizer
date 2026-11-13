import type { ThreeEvent } from '@react-three/fiber'
import { useEditorStoreApi } from '@/features/editor/store/context'

/** Pointer travel (px) beyond which a click was really a camera drag. */
const CLICK_SLOP_PX = 5

/**
 * Click handler factory for 3D objects: selects the clicked object (Shift adds
 * to the selection), ignoring clicks that ended a camera drag.
 */
export function usePick() {
  const api = useEditorStoreApi()
  return (event: ThreeEvent<MouseEvent>, id: string | null) => {
    if (event.delta > CLICK_SLOP_PX || !id) return
    event.stopPropagation()
    const state = api.getState()
    if (event.nativeEvent.shiftKey) state.toggleSelection(id)
    else state.setSelection([id])
  }
}
