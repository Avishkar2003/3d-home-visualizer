import { useEffect } from 'react'
import { toast } from 'sonner'
import { renderThumbnail } from '@/features/editor/export/thumbnail'
import { createAutoSaver } from '@/features/editor/hooks/autoSaver'
import type { EditorState, EditorStoreApi } from '@/features/editor/store/editorStore'
import { roomShapesOf } from '@/features/editor/utils/floors'
import { planOf } from '@/lib/projects/factory'
import { saveProjectData } from '@/lib/projects/repository'
import { describeStorageError } from '@/lib/storage/errors'

/** Quiet period before saving. Local writes are cheap, so this is short. */
export const AUTOSAVE_DELAY_MS = 1000
/** Save at least this often during continuous editing. */
export const AUTOSAVE_MAX_WAIT_MS = 30_000

/** The dashboard thumbnail shows the ground floor. */
function thumbnailPlan({ document, floorId, data, roomShapes }: EditorState) {
  const ground = document.floors[0]
  if (!ground || ground.id === floorId) return { data, roomShapes }
  return { data: planOf(document, ground.id), roomShapes: roomShapesOf(ground) }
}

/**
 * Saves the project to browser storage after changes (debounced), when the tab is
 * hidden, and when the editor unmounts. Warns before closing with unsaved work.
 * Each save also refreshes the dashboard thumbnail.
 */
export function useAutoSave(store: EditorStoreApi): void {
  useEffect(() => {
    let thumbnailFor: unknown = null

    const save = async () => {
      const state = store.getState()
      const { projectId, document, revision, savedRevision, gestureBase } = state
      // Mid-drag: skip; the end of the gesture schedules a save of the result.
      if (gestureBase || revision === savedRevision) return
      state.markSaving()
      try {
        let thumbnailUrl: string | null | undefined
        const ground = document.floors[0]
        if (thumbnailFor !== ground) {
          try {
            thumbnailUrl = renderThumbnail(thumbnailPlan(state))
          } catch (error) {
            // A thumbnail is nice to have; never let it block saving.
            console.warn('Could not render the thumbnail', error)
          }
        }
        await saveProjectData(projectId, document, { thumbnailUrl })
        if (thumbnailUrl !== undefined) thumbnailFor = ground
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
