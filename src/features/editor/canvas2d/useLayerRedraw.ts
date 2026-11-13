import { useLayoutEffect, useRef, type DependencyList } from 'react'
import type { Layer } from 'konva/lib/Layer'

/**
 * Konva redraws a layer when a shape's attributes change, but not when React
 * removes its last remaining children (e.g. deselecting hides every handle, or
 * deleting the only changed item), which leaves stale pixels on the canvas.
 * This schedules a redraw of the layer after each change of `deps` (Konva
 * batches redraws to at most one per animation frame).
 */
export function useLayerRedraw(deps: DependencyList) {
  const ref = useRef<Layer>(null)
  useLayoutEffect(() => {
    ref.current?.batchDraw()
    // eslint-disable-next-line react-hooks/exhaustive-deps -- the caller lists what the layer shows
  }, deps)
  return ref
}
