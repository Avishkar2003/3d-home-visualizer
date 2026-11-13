import { useEffect } from 'react'
import { toast } from 'sonner'
import type { EditorStoreApi } from '@/features/editor/store/editorStore'
import { formatLength } from '@/features/editor/utils/units'

/** Explains why an edit didn't happen when it would have left the home's boundary. */
export function useBoundaryNotice(api: EditorStoreApi) {
  useEffect(
    () =>
      api.subscribe((state, previous) => {
        if (state.boundaryBlocked === previous.boundaryBlocked) return
        const { boundary, unit } = state.data
        if (!boundary) return
        toast.info('That would go outside the home', {
          id: 'boundary-blocked',
          description: `Everything has to fit inside ${formatLength(boundary.width, unit)} × ${formatLength(boundary.depth, unit)}. Change the size in the properties panel.`,
        })
      }),
    [api],
  )
}
