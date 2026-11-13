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
  PNG_RESOLUTIONS,
  type PlanExportOptions,
} from '@/features/editor/export/planExport'
import { PAPER_SIZES, type Orientation, type PaperSize } from '@/features/editor/export/printLayout'
import { CheckboxField } from '@/features/editor/panels/fields/CheckboxField'
import { SegmentedControl } from '@/features/editor/panels/fields/SegmentedControl'
import { useEditorStore, useEditorStoreApi } from '@/features/editor/store/context'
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
}

function ExportForm({ onDone }: { onDone: () => void }) {
  const api = useEditorStoreApi()
  const empty = useEditorStore((s) => s.data.walls.length === 0 && s.data.furniture.length === 0)
  const [options, setOptions] = useState<PlanExportOptions>(lastOptions)
  const [busy, setBusy] = useState(false)
  const update = (patch: Partial<PlanExportOptions>) => {
    setOptions((current) => {
      lastOptions = { ...current, ...patch }
      return lastOptions
    })
  }

  const submit = async (event: SyntheticEvent) => {
    event.preventDefault()
    setBusy(true)
    try {
      const { title, data, roomShapes } = api.getState()
      const { blob, filename } = await exportPlan({ title, data, roomShapes }, options)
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
