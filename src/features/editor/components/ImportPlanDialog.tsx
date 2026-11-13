import { useId, useState, type DragEvent, type SyntheticEvent } from 'react'
import { ImageUp, LoaderCircle } from 'lucide-react'
import { toast } from 'sonner'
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
import {
  buildImportedPlan,
  classifyGap,
  underlayPlacement,
  type GapKind,
  type ImportedPlan,
  type ImportPlacement,
} from '@/features/editor/import/buildImportedPlan'
import { detectFloorPlan, type FloorPlanDetection } from '@/features/editor/import/detectFloorPlan'
import {
  ACCEPTED_IMAGE_TYPES,
  analysisPixels,
  checkImageFile,
  decodeImage,
  IMAGE_IMPORT_MESSAGES,
  ImageImportError,
  underlayDataUrl,
} from '@/features/editor/import/imageFile'
import { CheckboxField } from '@/features/editor/panels/fields/CheckboxField'
import { DimensionInput } from '@/features/editor/panels/fields/DimensionInput'
import { SegmentedControl } from '@/features/editor/panels/fields/SegmentedControl'
import { useEditorStore, useEditorStoreApi } from '@/features/editor/store/context'
import { parseHomeLength } from '@/features/editor/utils/boundary'
import { formatLength } from '@/features/editor/utils/units'
import { cn } from '@/lib/utils'

const UNDERLAY_OPACITY = 0.5

type Step =
  | { kind: 'choose'; error: string | null }
  | { kind: 'reading'; fileName: string }
  | { kind: 'review'; fileName: string; detection: FloorPlanDetection; src: string }

/** Upload a floor plan image: walls, doors and windows are read from it. */
export function ImportPlanDialog() {
  const api = useEditorStoreApi()
  const open = useEditorStore((s) => s.dialog === 'import')
  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next) api.getState().closeDialog()
      }}
    >
      <DialogContent className="sm:max-w-4xl">{open ? <ImportFlow /> : null}</DialogContent>
    </Dialog>
  )
}

function ImportFlow() {
  const [step, setStep] = useState<Step>({ kind: 'choose', error: null })

  const read = async (file: File) => {
    const problem = checkImageFile(file)
    if (problem) {
      setStep({ kind: 'choose', error: IMAGE_IMPORT_MESSAGES[problem] })
      return
    }
    setStep({ kind: 'reading', fileName: file.name })
    try {
      const image = await decodeImage(file)
      // Let the spinner paint before the analysis blocks the page briefly.
      await new Promise((resolve) => setTimeout(resolve, 20))
      const detection = detectFloorPlan(analysisPixels(image))
      setStep({ kind: 'review', fileName: file.name, detection, src: underlayDataUrl(image) })
    } catch (error) {
      setStep({
        kind: 'choose',
        error: error instanceof ImageImportError ? error.message : IMAGE_IMPORT_MESSAGES.unreadable,
      })
    }
  }

  if (step.kind === 'review') {
    return (
      <ImportReview
        detection={step.detection}
        src={step.src}
        fileName={step.fileName}
        onBack={() => {
          setStep({ kind: 'choose', error: null })
        }}
      />
    )
  }
  return (
    <>
      <DialogHeader>
        <DialogTitle>Import a floor plan</DialogTitle>
        <DialogDescription>
          Upload a picture of a floor plan. Walls, doors and windows are read from it in your
          browser; the image isn’t sent anywhere.
        </DialogDescription>
      </DialogHeader>
      {step.kind === 'reading' ? (
        <div
          role="status"
          className="flex h-56 flex-col items-center justify-center gap-2 rounded-lg border text-sm text-muted-foreground"
        >
          <LoaderCircle className="size-5 animate-spin" aria-hidden="true" />
          Reading {step.fileName}…
        </div>
      ) : (
        <DropZone
          error={step.error}
          onFile={(file) => {
            void read(file)
          }}
        />
      )}
    </>
  )
}

function DropZone({ error, onFile }: { error: string | null; onFile: (file: File) => void }) {
  const inputId = useId()
  const [over, setOver] = useState(false)
  const onDrop = (event: DragEvent<HTMLLabelElement>) => {
    event.preventDefault()
    setOver(false)
    const file = event.dataTransfer.files[0]
    if (file) onFile(file)
  }
  return (
    <div className="space-y-3">
      <label
        htmlFor={inputId}
        onDragOver={(event) => {
          event.preventDefault()
          setOver(true)
        }}
        onDragLeave={() => {
          setOver(false)
        }}
        onDrop={onDrop}
        className={cn(
          'flex h-56 cursor-pointer flex-col items-center justify-center gap-2 rounded-lg border border-dashed text-center text-sm transition-colors hover:bg-muted/40',
          over && 'border-primary bg-primary/5',
        )}
      >
        <ImageUp className="size-8 text-muted-foreground" aria-hidden="true" />
        <span className="font-medium">Drop an image here, or click to choose one</span>
        <span className="text-xs text-muted-foreground">
          PNG, JPG or WebP. Works best with solid dark walls on a light background.
        </span>
        <input
          id={inputId}
          type="file"
          accept={ACCEPTED_IMAGE_TYPES.join(',')}
          className="sr-only"
          onChange={(event) => {
            const file = event.target.files?.[0]
            event.target.value = ''
            if (file) onFile(file)
          }}
        />
      </label>
      {error ? <FieldError>{error}</FieldError> : null}
    </div>
  )
}

const OVERLAY = { wall: '#ef4444', door: '#16a34a', window: '#2563eb' } as const

/** What was found, drawn over the image (in image pixels). */
function DetectionOverlay({
  detection,
  kinds,
}: {
  detection: FloorPlanDetection
  kinds: readonly (GapKind | null)[]
}) {
  const { width, height, segments, gaps } = detection
  const stroke = Math.max(1.5, Math.max(width, height) / 450)
  const line = (axis: 'h' | 'v', pos: number, a: number, b: number) =>
    axis === 'h' ? { x1: a, y1: pos, x2: b, y2: pos } : { x1: pos, y1: a, x2: pos, y2: b }
  return (
    <svg
      viewBox={`0 0 ${String(width)} ${String(height)}`}
      className="pointer-events-none absolute inset-0 size-full"
      aria-hidden="true"
    >
      {segments.map((s, i) => (
        <line
          key={`s${String(i)}`}
          {...line(s.axis, s.pos, s.start, s.end)}
          stroke={OVERLAY.wall}
          strokeWidth={stroke}
          strokeLinecap="square"
        />
      ))}
      {gaps.map((gap, i) => {
        const kind = kinds[i]
        if (!kind) return null
        return (
          <line
            key={`g${String(i)}`}
            {...line(gap.axis, gap.pos, gap.from, gap.to)}
            stroke={kind === 'join' ? OVERLAY.wall : OVERLAY[kind]}
            strokeWidth={kind === 'join' ? stroke : stroke * 2.2}
          />
        )
      })}
    </svg>
  )
}

function plural(count: number, word: string) {
  return `${String(count)} ${word}${count === 1 ? '' : 's'}`
}

function summary(plan: ImportedPlan): string {
  return `${plural(plan.walls.length, 'wall')}, ${plural(plan.doors.length, 'door')} and ${plural(plan.windows.length, 'window')}`
}

function ImportReview({
  detection,
  src,
  fileName,
  onBack,
}: {
  detection: FloorPlanDetection
  src: string
  fileName: string
  onBack: () => void
}) {
  const api = useEditorStoreApi()
  const { boundary, unit, empty } = useEditorStore(
    useShallow((s) => ({
      boundary: s.data.boundary,
      unit: s.data.unit,
      empty: s.data.walls.length === 0 && s.data.furniture.length === 0,
    })),
  )
  const { bounds } = detection
  const found = bounds !== null
  const [mode, setMode] = useState<'walls' | 'trace'>(found ? 'walls' : 'trace')
  const [keepImage, setKeepImage] = useState(true)
  // Proportions of what the size refers to: the house outline, or the whole image.
  const aspect = bounds
    ? (bounds.maxY - bounds.minY) / (bounds.maxX - bounds.minX)
    : detection.height / detection.width
  const [width, setWidth] = useState(() =>
    boundary && found ? formatLength(boundary.width, unit) : '',
  )
  // Left empty, the depth follows the width in the drawing's proportions. The
  // estimate is only a placeholder, so it's clear the real value can be typed.
  const [depth, setDepth] = useState(() =>
    boundary && found ? formatLength(boundary.depth, unit) : '',
  )
  const [submitted, setSubmitted] = useState(false)

  const parsedWidth = parseHomeLength(width, unit)
  const estimate = parsedWidth.ok ? formatLength(parsedWidth.meters * aspect, unit) : null
  const parsedDepth = parseHomeLength(depth.trim() ? depth : (estimate ?? ''), unit)
  const origin = boundary ? { x: boundary.x, y: boundary.y } : { x: 0, y: 0 }
  const placement: ImportPlacement | null =
    parsedWidth.ok && parsedDepth.ok
      ? { width: parsedWidth.meters, depth: parsedDepth.meters, origin }
      : null
  // Both are quick (a few ms), so they're simply recomputed as the size is typed.
  const plan = placement && found ? buildImportedPlan(detection, placement) : null
  // Until the size is known, gaps are shown by what's drawn in them alone.
  const kinds = detection.gaps.map((gap) => {
    if (!placement || !bounds) return classifyGap(gap, 1)
    const scale =
      gap.axis === 'h'
        ? placement.width / (bounds.maxX - bounds.minX)
        : placement.depth / (bounds.maxY - bounds.minY)
    return classifyGap(gap, (gap.to - gap.from) * scale)
  })

  const sizeError = !parsedWidth.ok
    ? parsedWidth.message
    : !parsedDepth.ok
      ? parsedDepth.message
      : null

  const submit = (event: SyntheticEvent) => {
    event.preventDefault()
    setSubmitted(true)
    if (!placement) return
    const state = api.getState()
    const underlay = {
      src,
      ...underlayPlacement(detection, placement),
      opacity: UNDERLAY_OPACITY,
      visible: true,
    }
    if (mode === 'walls' && plan) {
      state.importPlan({
        plan,
        boundary: { ...origin, width: placement.width, depth: placement.depth },
        underlay: keepImage ? underlay : null,
      })
      const rooms = api.getState().data.rooms.length
      toast.success(`Created ${summary(plan)}`, {
        description:
          rooms > 0
            ? `${plural(rooms, 'room')} found. Double-click a room to name it.`
            : 'Check the walls against the image and fix anything that was missed.',
      })
    } else {
      state.setUnderlay(underlay)
      state.fitView()
      toast.success('Floor plan image added', {
        description: 'Trace over it with the Wall tool (W).',
      })
    }
    state.closeDialog()
  }

  const sizeLabel = found ? 'outside walls' : 'whole image'
  return (
    <form onSubmit={submit} noValidate className="space-y-4">
      <DialogHeader>
        <DialogTitle>Import a floor plan</DialogTitle>
        <DialogDescription className="truncate">{fileName}</DialogDescription>
      </DialogHeader>
      <div className="grid gap-5 md:grid-cols-[minmax(0,1fr)_17rem]">
        <figure className="space-y-2">
          <div className="relative overflow-hidden rounded-lg border bg-white">
            <img src={src} alt="The uploaded floor plan" className="block h-auto w-full" />
            <DetectionOverlay detection={detection} kinds={kinds} />
          </div>
          {found ? (
            <figcaption className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
              <span className="flex items-center gap-1.5">
                <span className="h-0.5 w-4" style={{ background: OVERLAY.wall }} /> Walls
              </span>
              <span className="flex items-center gap-1.5">
                <span className="h-1 w-4" style={{ background: OVERLAY.door }} /> Doors
              </span>
              <span className="flex items-center gap-1.5">
                <span className="h-1 w-4" style={{ background: OVERLAY.window }} /> Windows
              </span>
            </figcaption>
          ) : null}
        </figure>

        <div className="space-y-4">
          {found ? (
            <SegmentedControl
              id="import-mode"
              label="Use the image to"
              value={mode}
              options={[
                { value: 'walls', label: 'Create walls' },
                { value: 'trace', label: 'Trace it myself' },
              ]}
              onChange={setMode}
            />
          ) : (
            <p className="rounded-lg border border-dashed p-3 text-sm text-muted-foreground">
              No walls could be found in this image. It can still go under your plan as a tracing
              image.
            </p>
          )}

          <fieldset className="space-y-2">
            <legend className="text-sm font-medium">Real size ({sizeLabel})</legend>
            <p className="text-xs text-muted-foreground">
              Use the overall dimensions written on the plan.
            </p>
            <div className="grid grid-cols-2 gap-2">
              <DimensionInput
                id="import-width"
                label="Width"
                value={width}
                placeholder={unit === 'm' ? 'e.g. 15' : 'e.g. 50′'}
                invalid={submitted && !parsedWidth.ok}
                autoFocus
                onChange={setWidth}
              />
              {found ? (
                <DimensionInput
                  id="import-depth"
                  label="Depth"
                  value={depth}
                  placeholder={estimate ? `≈ ${estimate}` : 'From the width'}
                  invalid={submitted && !parsedDepth.ok}
                  onChange={setDepth}
                />
              ) : null}
            </div>
            {submitted && sizeError ? <FieldError>{sizeError}</FieldError> : null}
          </fieldset>

          {mode === 'walls' ? (
            <>
              <p className="text-sm" aria-live="polite">
                {plan
                  ? `Will create ${summary(plan)}.`
                  : 'Enter the size to see what will be created.'}
              </p>
              <CheckboxField
                id="import-keep-image"
                label="Keep the image under the plan"
                checked={keepImage}
                onChange={setKeepImage}
              />
              {!empty ? (
                <p className="text-xs text-muted-foreground">
                  This replaces what’s on the plan now. You can undo it.
                </p>
              ) : null}
            </>
          ) : null}
        </div>
      </div>
      <DialogFooter>
        <Button type="button" variant="ghost" className="sm:mr-auto" onClick={onBack}>
          Choose another image
        </Button>
        <Button
          type="button"
          variant="outline"
          onClick={() => {
            api.getState().closeDialog()
          }}
        >
          Cancel
        </Button>
        <Button type="submit">{mode === 'walls' ? 'Create plan' : 'Add image'}</Button>
      </DialogFooter>
    </form>
  )
}
