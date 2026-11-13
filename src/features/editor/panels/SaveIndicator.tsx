import { CloudCheck, CloudOff, LoaderCircle } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { useEditorStore, useEditorStoreApi } from '@/features/editor/store/context'
import { selectSaveStatus } from '@/features/editor/store/selectors'

/** "Saved" / "Saving…" / "Unsaved changes" / "Save failed · Retry". */
export function SaveIndicator() {
  const api = useEditorStoreApi()
  const status = useEditorStore(selectSaveStatus)

  return (
    <div
      role="status"
      aria-live="polite"
      className="flex items-center gap-1.5 text-xs text-muted-foreground"
    >
      {status === 'saving' ? (
        <>
          <LoaderCircle className="size-3.5 animate-spin" aria-hidden="true" />
          Saving…
        </>
      ) : status === 'unsaved' ? (
        <>
          <span className="size-1.5 rounded-full bg-amber-400" aria-hidden="true" />
          Unsaved changes
        </>
      ) : status === 'error' ? (
        <>
          <CloudOff className="size-3.5 text-destructive" aria-hidden="true" />
          <span className="text-destructive">Save failed</span>
          <Button
            variant="ghost"
            size="xs"
            onClick={() => {
              api.getState().requestSave()
            }}
          >
            Retry
          </Button>
        </>
      ) : (
        <>
          <CloudCheck className="size-3.5" aria-hidden="true" />
          Saved
        </>
      )}
    </div>
  )
}
