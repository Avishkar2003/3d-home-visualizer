import { useState, type SyntheticEvent } from 'react'
import { Download, LoaderCircle } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import {
  exportPlan,
  type ExportFloor,
  PNG_RESOLUTIONS,
  type PlanExportOptions,
} from '@/features/editor/export/planExport'
import { PAPER_SIZES, type Orientation, type PaperSize } from '@/features/editor/export/printLayout'
import { CheckboxField } from '@/features/editor/panels/fields/CheckboxField'
import { SegmentedControl } from '@/features/editor/panels/fields/SegmentedControl'
import { useEditorStore, useEditorStoreApi } from '@/features/editor/store/context'
import type { EditorState } from '@/features/editor/store/editorStore'
import { roomShapesOf } from '@/features/editor/utils/floors'
import { floorOf, planOf } from '@/lib/projects/factory'
import { downloadBlob } from '@/lib/download'

const FORMATS = [
  { value: 'png', label: 'PNG image' },
  { value: 'pdf', label: 'PDF (to scale)' },
] as const

const PAPERS = Object.entries(PAPER_SIZES).map(([value, paper]) => ({
  value: value as PaperSize,
  label: paper.label,
}))

const ORIENTATIONS: readonly { value: Orientation; label: string }[] = [
  { value: 'auto', label: 'Auto' },
  { value: 'portrait', label: 'Portrait' },
  { value: 'landscape', label: 'Landscape' },
]

/** Remembered for the session, so repeated exports keep the same settings. */
let lastOptions: PlanExportOptions = {
  format: 'pdf',
  resolution: 'high',
  paper: 'a4',
  orientation: 'auto',
  furniture: true,
  dimensions: true,
  floors: 'all',
}

const FLOOR_CHOICES = [
  { value: 'current', label: 'This floor' },
  { value: 'all', label: 'All floors' },
] as const

/** What to export: the active floor, or every floor (with names when there are several). */
function exportFloors(state: EditorState, which: PlanExportOptions['floors']): ExportFloor[] {
  const { document, floorId, data, roomShapes } = state
  const named = document.floors.length > 1
  const current = floorOf(document, floorId)
  if (which === 'current') return [{ data, roomShapes, name: named ? current.name : undefined }]
  return document.floors.map((floor) =>
    floor.id === floorId
      ? { data, roomShapes, name: named ? floor.name : undefined }
      : {
          data: planOf(document, floor.id),
          roomShapes: roomShapesOf(floor),
          name: named ? floor.name : undefined,
        },
  )
}

function ExportForm({ onDone }: { onDone: () => void }) {
  const api = useEditorStoreApi()
  const emptyHere = useEditorStore(
    (s) => s.data.walls.length === 0 && s.data.furniture.length === 0,
  )
  const emptyAll = useEditorStore((s) =>
    s.document.floors.every((f) => f.walls.length === 0 && f.furniture.length === 0),
  )
  const multiFloor = useEditorStore((s) => s.document.floors.length > 1)
  const [options, setOptions] = useState<PlanExportOptions>(lastOptions)
  const [busy, setBusy] = useState(false)
  const update = (patch: Partial<PlanExportOptions>) => {
    setOptions((current) => {
      lastOptions = { ...current, ...patch }
      return lastOptions
    })
  }

  const empty = options.format === 'pdf' && options.floors === 'all' ? emptyAll : emptyHere

  const submit = async (event: SyntheticEvent) => {
    event.preventDefault()
    setBusy(true)
    try {
      const state = api.getState()
      // A PNG is one image: always the floor being edited.
      const which = options.format === 'png' ? 'current' : options.floors
      const { blob, filename } = await exportPlan(
        { title: state.title, floors: exportFloors(state, which) },
        options,
      )
      downloadBlob(blob, filename)
      toast.success(`Exported ${filename}`)
      onDone()
    } catch (error) {
      toast.error('Couldn’t export the plan', {
        description: error instanceof Error ? error.message : 'Please try again.',
      })
    } finally {
      setBusy(false)
    }
  }

  return (
    <form onSubmit={(event) => void submit(event)} className="space-y-4">
      <SegmentedControl
        id="export-format"
        label="Format"
        value={options.format}
        options={FORMATS}
        onChange={(format) => {
          update({ format })
        }}
      />
      {options.format === 'png' ? (
        <SegmentedControl
          id="export-resolution"
          label="Resolution"
          value={options.resolution}
          options={PNG_RESOLUTIONS.map((r) => ({
            value: r.id,
            label: `${r.label} (${r.pxPerMeter} px/m)`,
          }))}
          onChange={(resolution) => {
            update({ resolution })
          }}
        />
      ) : (
        <div className="grid grid-cols-2 gap-3">
          <SegmentedControl
            id="export-paper"
            label="Paper"
            value={options.paper}
            options={PAPERS}
            onChange={(paper) => {
              update({ paper })
            }}
          />
          <SegmentedControl
            id="export-orientation"
            label="Orientation"
            value={options.orientation}
            options={ORIENTATIONS}
            onChange={(orientation) => {
              update({ orientation })
            }}
          />
          {multiFloor ? (
            <div className="col-span-2">
              <SegmentedControl
                id="export-floors"
                label="Floors (one page each)"
                value={options.floors}
                options={FLOOR_CHOICES}
                onChange={(floors) => {
                  update({ floors })
                }}
              />
            </div>
          ) : null}
        </div>
      )}
      <fieldset className="space-y-2">
        <legend className="mb-1.5 text-xs text-muted-foreground">Include</legend>
        <CheckboxField
          id="export-furniture"
          label="Furniture"
          checked={options.furniture}
          onChange={(furniture) => {
            update({ furniture })
          }}
        />
        <CheckboxField
          id="export-dimensions"
          label="Wall lengths"
          checked={options.dimensions}
          onChange={(dimensions) => {
            update({ dimensions })
          }}
        />
      </fieldset>
      {options.format === 'pdf' ? (
        <p className="text-xs text-muted-foreground">
          The plan is drawn at a standard architectural scale (such as 1:50) that fits the page,
          with a scale bar, so it can be measured when printed at 100%.
        </p>
      ) : null}
      {empty ? (
        <p role="alert" className="text-sm text-muted-foreground">
          The plan is empty. Draw some walls or add furniture first.
        </p>
      ) : null}
      <DialogFooter>
        <Button type="button" variant="outline" onClick={onDone}>
          Cancel
        </Button>
        <Button type="submit" disabled={busy || empty}>
          {busy ? (
            <LoaderCircle className="animate-spin" data-icon="inline-start" />
          ) : (
            <Download data-icon="inline-start" />
          )}
          {busy ? 'Exporting…' : `Download ${options.format.toUpperCase()}`}
        </Button>
      </DialogFooter>
    </form>
  )
}

/** Plan export (PNG / PDF), opened from the toolbar's Export menu. */
export function ExportDialog() {
  const api = useEditorStoreApi()
  const open = useEditorStore((s) => s.dialog === 'export')
  const close = () => {
    api.getState().closeDialog()
  }
  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next) close()
      }}
    >
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Export plan</DialogTitle>
          <DialogDescription>
            Download the 2D floor plan as an image, or as a PDF for printing.
          </DialogDescription>
        </DialogHeader>
        {open ? <ExportForm onDone={close} /> : null}
      </DialogContent>
    </Dialog>
  )
}
