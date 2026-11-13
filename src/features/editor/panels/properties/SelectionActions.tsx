import { Copy, RotateCcw, RotateCw, Trash2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { useEditorStore, useEditorStoreApi } from '@/features/editor/store/context'
import { selectCanRotate } from '@/features/editor/store/selectors'

/** Rotate / duplicate / delete for the current selection. */
export function SelectionActions() {
  const api = useEditorStoreApi()
  const canRotate = useEditorStore(selectCanRotate)
  return (
    <div className="space-y-2 p-3">
      {canRotate ? (
        <div className="grid grid-cols-2 gap-2">
          <Button
            variant="outline"
            size="sm"
            aria-keyshortcuts="Q"
            onClick={() => {
              api.getState().rotateSelection(-90)
            }}
          >
            <RotateCcw data-icon="inline-start" />
            Rotate left
          </Button>
          <Button
            variant="outline"
            size="sm"
            aria-keyshortcuts="E"
            onClick={() => {
              api.getState().rotateSelection(90)
            }}
          >
            <RotateCw data-icon="inline-start" />
            Rotate right
          </Button>
        </div>
      ) : null}
      <div className="grid grid-cols-2 gap-2">
        <Button
          variant="outline"
          size="sm"
          onClick={() => {
            api.getState().duplicateSelection()
          }}
        >
          <Copy data-icon="inline-start" />
          Duplicate
        </Button>
        <Button
          variant="destructive"
          size="sm"
          onClick={() => {
            api.getState().deleteSelection()
          }}
        >
          <Trash2 data-icon="inline-start" />
          Delete
        </Button>
      </div>
    </div>
  )
}
