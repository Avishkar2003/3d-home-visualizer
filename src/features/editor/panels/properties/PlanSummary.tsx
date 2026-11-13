import { Calculator, ImageUp } from 'lucide-react'
import { useShallow } from 'zustand/react/shallow'
import { Button } from '@/components/ui/button'
import { Kbd } from '@/components/ui/kbd'
import { DEFAULT_CURRENCY, estimateCost, formatMoney } from '@/features/editor/costs/estimate'
import { CheckboxField } from '@/features/editor/panels/fields/CheckboxField'
import { SegmentedControl } from '@/features/editor/panels/fields/SegmentedControl'
import { Section } from '@/features/editor/panels/properties/Section'
import { useEditorStore, useEditorStoreApi } from '@/features/editor/store/context'
import { formatArea, formatLength } from '@/features/editor/utils/units'

const OPACITIES = [
  { value: '0.25', label: '25%' },
  { value: '0.5', label: '50%' },
  { value: '0.75', label: '75%' },
  { value: '1', label: '100%' },
] as const

/** The home's outer size (drawing stays inside it) and the import entry point. */
function HomeSection() {
  const api = useEditorStoreApi()
  const { boundary, unit } = useEditorStore(
    useShallow((s) => ({ boundary: s.data.boundary, unit: s.data.unit })),
  )
  return (
    <Section title="Home size">
      <p className="text-sm">
        {boundary ? (
          <span className="font-medium">
            {formatLength(boundary.width, unit)} × {formatLength(boundary.depth, unit)}
          </span>
        ) : (
          <span className="text-muted-foreground">Not set: you can draw anywhere.</span>
        )}
      </p>
      <div className="flex flex-wrap gap-2">
        <Button
          variant="outline"
          size="sm"
          onClick={() => {
            api.getState().openDialog('home')
          }}
        >
          {boundary ? 'Change size…' : 'Set size…'}
        </Button>
        <Button
          variant="outline"
          size="sm"
          onClick={() => {
            api.getState().openDialog('import')
          }}
        >
          <ImageUp data-icon="inline-start" />
          Import plan…
        </Button>
      </div>
    </Section>
  )
}

/** The estimated cost of the whole home, with a way into the details. */
function CostSection() {
  const api = useEditorStoreApi()
  const { floors, costs } = useEditorStore(
    useShallow((s) => ({ floors: s.document.floors, costs: s.document.costs })),
  )
  const estimate = estimateCost(floors, costs)
  return (
    <Section title="Cost estimate">
      <p className="text-sm">
        {estimate.lines.length > 0 ? (
          <span className="text-lg font-semibold tabular-nums">
            {formatMoney(estimate.total, costs?.currency ?? DEFAULT_CURRENCY)}
          </span>
        ) : (
          <span className="text-muted-foreground">Nothing to price yet.</span>
        )}
      </p>
      <Button
        variant="outline"
        size="sm"
        onClick={() => {
          api.getState().openDialog('costs')
        }}
      >
        <Calculator data-icon="inline-start" />
        Details and prices…
      </Button>
    </Section>
  )
}

/** Visibility, opacity and removal of the imported floor plan image. */
function UnderlaySection() {
  const api = useEditorStoreApi()
  const underlay = useEditorStore((s) => s.data.underlay)
  if (!underlay) return null
  const opacity = OPACITIES.reduce((best, option) =>
    Math.abs(Number(option.value) - underlay.opacity) <
    Math.abs(Number(best.value) - underlay.opacity)
      ? option
      : best,
  ).value
  return (
    <Section title="Floor plan image">
      <CheckboxField
        id="underlay-visible"
        label="Show under the plan"
        checked={underlay.visible}
        onChange={(visible) => {
          api.getState().updateUnderlay({ visible })
        }}
      />
      <SegmentedControl
        id="underlay-opacity"
        label="Opacity"
        value={opacity}
        options={OPACITIES}
        onChange={(value) => {
          api.getState().updateUnderlay({ opacity: Number(value), visible: true })
        }}
      />
      <Button
        variant="outline"
        size="sm"
        onClick={() => {
          api.getState().setUnderlay(null)
        }}
      >
        Remove image
      </Button>
    </Section>
  )
}

const SHORTCUTS: readonly { keys: string; action: string }[] = [
  { keys: 'V W D N R M', action: 'Switch tools' },
  { keys: 'Ctrl Z / Ctrl Y', action: 'Undo / redo' },
  { keys: 'Ctrl D', action: 'Duplicate' },
  { keys: 'Del', action: 'Delete' },
  { keys: 'Q / E', action: 'Rotate (Shift: 15°)' },
  { keys: 'F / Shift F', action: 'Flip door' },
  { keys: 'Esc', action: 'Finish / deselect' },
  { keys: 'Space + drag', action: 'Pan' },
  { keys: 'Scroll', action: 'Zoom' },
  { keys: 'Shift', action: '15° angles, add to selection' },
  { keys: 'Alt + drag', action: 'Move without wall snapping' },
]

export function PlanSummary() {
  const { walls, rooms, furniture, totalArea, unit } = useEditorStore(
    useShallow((s) => ({
      walls: s.data.walls.length,
      rooms: s.data.rooms.length,
      furniture: s.data.furniture.length,
      totalArea: s.data.rooms.reduce((sum, room) => sum + room.area, 0),
      unit: s.data.unit,
    })),
  )
  return (
    <>
      <Section title="Plan">
        <dl className="grid grid-cols-2 gap-x-2 gap-y-3 text-sm">
          <div>
            <dt className="text-xs text-muted-foreground">Walls</dt>
            <dd className="font-medium">{walls}</dd>
          </div>
          <div>
            <dt className="text-xs text-muted-foreground">Rooms</dt>
            <dd className="font-medium">{rooms}</dd>
          </div>
          <div>
            <dt className="text-xs text-muted-foreground">Furniture</dt>
            <dd className="font-medium">{furniture}</dd>
          </div>
          <div>
            <dt className="text-xs text-muted-foreground">Floor area</dt>
            <dd className="font-medium">{formatArea(totalArea, unit)}</dd>
          </div>
        </dl>
        <p className="text-xs text-muted-foreground">
          Select something to edit it. Drag furniture in from the library on the left.
        </p>
      </Section>
      <HomeSection />
      <CostSection />
      <UnderlaySection />
      <Section title="Shortcuts">
        <ul className="space-y-1.5 text-xs">
          {SHORTCUTS.map((item) => (
            <li key={item.action} className="flex items-center justify-between gap-2">
              <span className="text-muted-foreground">{item.action}</span>
              <Kbd>{item.keys}</Kbd>
            </li>
          ))}
        </ul>
      </Section>
    </>
  )
}
