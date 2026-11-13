import { useEffect } from 'react'
import { toast } from 'sonner'
import { renderThumbnail } from '@/features/editor/export/thumbnail'
import { createAutoSaver } from '@/features/editor/hooks/autoSaver'
import type { EditorStoreApi } from '@/features/editor/store/editorStore'
import { saveProjectData } from '@/lib/projects/repository'
import { describeStorageError } from '@/lib/storage/errors'

/** Quiet period before saving. Local writes are cheap, so this is short. */
export const AUTOSAVE_DELAY_MS = 1000
/** Save at least this often during continuous editing. */
export const AUTOSAVE_MAX_WAIT_MS = 30_000

/**
 * Saves the plan to browser storage after changes (debounced), when the tab is
 * hidden, and when the editor unmounts. Warns before closing with unsaved work.
 * Each save also refreshes the dashboard thumbnail.
 */
export function useAutoSave(store: EditorStoreApi): void {
  useEffect(() => {
    let thumbnailFor: unknown = null

    const save = async () => {
      const { projectId, data, roomShapes, revision, savedRevision, gestureBase } = store.getState()
      // Mid-drag: skip; the end of the gesture schedules a save of the result.
      if (gestureBase || revision === savedRevision) return
      store.getState().markSaving()
      try {
        let thumbnailUrl: string | null | undefined
        if (thumbnailFor !== data) {
          try {
            thumbnailUrl = renderThumbnail({ data, roomShapes })
          } catch (error) {
            // A thumbnail is nice to have; never let it block saving.
            console.warn('Could not render the thumbnail', error)
          }
        }
        await saveProjectData(projectId, data, { thumbnailUrl })
        if (thumbnailUrl !== undefined) thumbnailFor = data
        store.getState().markSaved(revision)
      } catch (error) {
        store.getState().markSaveError()
        throw error
      }
    }

    const saver = createAutoSaver({
      save,
      delay: AUTOSAVE_DELAY_MS,
      maxWait: AUTOSAVE_MAX_WAIT_MS,
      onError: (error) => {
        const { title, message } = describeStorageError(error)
        toast.error(`Couldn't save: ${title}`, { description: message, id: 'autosave-error' })
      },
    })

    const unsubscribe = store.subscribe((state, previous) => {
      const gestureEnded = previous.gestureBase !== null && state.gestureBase === null
      if (
        state.revision !== previous.revision ||
        state.saveRequest !== previous.saveRequest ||
        gestureEnded
      ) {
        saver.schedule()
      }
    })

    const onVisibilityChange = () => {
      if (document.visibilityState === 'hidden') void saver.flush()
    }
    const onBeforeUnload = (event: BeforeUnloadEvent) => {
      const { revision, savedRevision } = store.getState()
      if (revision === savedRevision) return
      void saver.flush()
      event.preventDefault()
    }

    document.addEventListener('visibilitychange', onVisibilityChange)
    window.addEventListener('beforeunload', onBeforeUnload)

    return () => {
      unsubscribe()
      document.removeEventListener('visibilitychange', onVisibilityChange)
      window.removeEventListener('beforeunload', onBeforeUnload)
      // Leaving the editor (route change): save whatever is pending.
      void saver.flush().finally(() => {
        saver.dispose()
      })
    }
  }, [store])
}
