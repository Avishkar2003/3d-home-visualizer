import { useState, type SyntheticEvent } from 'react'
import { ImageUp } from 'lucide-react'
import { useShallow } from 'zustand/react/shallow'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { FieldError } from '@/components/ui/field'
import { DimensionInput } from '@/features/editor/panels/fields/DimensionInput'
import { useEditorStore, useEditorStoreApi } from '@/features/editor/store/context'
import {
  floorsContentBounds,
  parseHomeLength,
  placeBoundary,
} from '@/features/editor/utils/boundary'
import { formatLength } from '@/features/editor/utils/units'

/**
 * Sets the home's outer size. Opens by itself for a new, empty project; after
 * that it's reached from the properties panel.
 */
export function HomeSizeDialog() {
  const api = useEditorStoreApi()
  const open = useEditorStore((s) => s.dialog === 'home')
  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next) api.getState().closeDialog()
      }}
    >
      <DialogContent className="sm:max-w-md">{open ? <HomeSizeForm /> : null}</DialogContent>
    </Dialog>
  )
}

function HomeSizeForm() {
  const api = useEditorStoreApi()
  const { boundary, unit, empty } = useEditorStore(
    useShallow((s) => ({
      boundary: s.data.boundary,
      unit: s.data.unit,
      empty: s.document.floors.every((f) => f.walls.length === 0 && f.furniture.length === 0),
    })),
  )
  const [width, setWidth] = useState(() => (boundary ? formatLength(boundary.width, unit) : ''))
  const [depth, setDepth] = useState(() => (boundary ? formatLength(boundary.depth, unit) : ''))
  const [error, setError] = useState<{ field: 'width' | 'depth' | 'both'; message: string } | null>(
    null,
  )
  const setup = empty && !boundary
  const example = unit === 'm' ? 'e.g. 12' : 'e.g. 40′'

  const submit = (event: SyntheticEvent) => {
    event.preventDefault()
    const w = parseHomeLength(width, unit)
    if (!w.ok) {
      setError({ field: 'width', message: w.message })
      return
    }
    const d = parseHomeLength(depth, unit)
    if (!d.ok) {
      setError({ field: 'depth', message: d.message })
      return
    }
    // The size is shared by every floor, so all of them have to fit.
    const { data, document } = api.getState()
    const placement = placeBoundary(
      { width: w.meters, depth: d.meters },
      data.boundary,
      floorsContentBounds(document.floors),
    )
    if (!placement.ok) {
      const needed = `${formatLength(placement.needed.width, unit)} × ${formatLength(placement.needed.depth, unit)}`
      setError({
        field: 'both',
        message: `What you’ve drawn is ${needed}. Make the home at least that big.`,
      })
      return
    }
    api.getState().setBoundary(placement.boundary)
    api.getState().closeDialog()
    if (empty) api.getState().fitView()
  }

  return (
    <form onSubmit={submit} noValidate className="space-y-4">
      <DialogHeader>
        <DialogTitle>{setup ? 'Set up your home' : 'Home size'}</DialogTitle>
        <DialogDescription>
          Enter the outer size of the home. Walls and furniture have to stay inside it.
        </DialogDescription>
      </DialogHeader>
      <div className="grid grid-cols-[1fr_auto_1fr] items-end gap-2">
        <DimensionInput
          id="home-width"
          label="Width"
          value={width}
          placeholder={example}
          invalid={error?.field === 'width' || error?.field === 'both'}
          autoFocus
          onChange={(value) => {
            setWidth(value)
            setError(null)
          }}
        />
        <span className="pb-2 text-muted-foreground" aria-hidden="true">
          ×
        </span>
        <DimensionInput
          id="home-depth"
          label="Depth"
          value={depth}
          placeholder={unit === 'm' ? 'e.g. 10' : 'e.g. 30′'}
          invalid={error?.field === 'depth' || error?.field === 'both'}
          onChange={(value) => {
            setDepth(value)
            setError(null)
          }}
        />
      </div>
      {error ? <FieldError>{error.message}</FieldError> : null}
      {setup ? (
        <div className="rounded-lg border border-dashed p-3 text-sm">
          <p className="text-muted-foreground">Have a floor plan drawing with the sizes on it?</p>
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="mt-2"
            onClick={() => {
              api.getState().openDialog('import')
            }}
          >
            <ImageUp data-icon="inline-start" />
            Import a floor plan image…
          </Button>
        </div>
      ) : null}
      <DialogFooter>
        {setup ? (
          <Button
            type="button"
            variant="ghost"
            onClick={() => {
              api.getState().closeDialog()
            }}
          >
            Skip for now
          </Button>
        ) : boundary ? (
          <Button
            type="button"
            variant="ghost"
            className="sm:mr-auto"
            onClick={() => {
              api.getState().setBoundary(null)
              api.getState().closeDialog()
            }}
          >
            Remove size limit
          </Button>
        ) : null}
        {!setup ? (
          <Button
            type="button"
            variant="outline"
            onClick={() => {
              api.getState().closeDialog()
            }}
          >
            Cancel
          </Button>
        ) : null}
        <Button type="submit">{setup ? 'Start drawing' : 'Save'}</Button>
      </DialogFooter>
    </form>
  )
}
