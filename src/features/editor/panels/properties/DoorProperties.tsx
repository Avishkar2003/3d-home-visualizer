import { FlipHorizontal2, FlipVertical2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { LIMITS } from '@/features/editor/constants'
import { LengthField } from '@/features/editor/panels/fields/LengthField'
import { SegmentedControl } from '@/features/editor/panels/fields/SegmentedControl'
import { Section } from '@/features/editor/panels/properties/Section'
import { SelectionActions } from '@/features/editor/panels/properties/SelectionActions'
import { useEditorStoreApi } from '@/features/editor/store/context'
import type { Door, DoorType, Unit } from '@/types/project'

const DOOR_TYPES: readonly { value: DoorType; label: string }[] = [
  { value: 'single', label: 'Single' },
  { value: 'double', label: 'Double' },
  { value: 'sliding', label: 'Sliding' },
]

export function DoorProperties({ door, unit }: { door: Door; unit: Unit }) {
  const api = useEditorStoreApi()
  const sliding = door.type === 'sliding'
  return (
    <>
      <Section title="Door">
        <LengthField
          id="door-width"
          label="Width"
          value={door.width}
          unit={unit}
          {...LIMITS.doorWidth}
          onCommit={(width) => {
            api.getState().updateDoor(door.id, { width })
          }}
        />
        <SegmentedControl
          id="door-type"
          label="Type"
          value={door.type}
          options={DOOR_TYPES}
          onChange={(type) => {
            api.getState().updateDoor(door.id, { type })
          }}
        />
      </Section>
      <Section title={sliding ? 'Panels' : 'Swing'}>
        <div className="grid grid-cols-2 gap-2">
          <Button
            variant="outline"
            size="sm"
            disabled={door.type === 'double'}
            aria-keyshortcuts="Shift+F"
            onClick={() => {
              api.getState().updateDoor(door.id, {
                hinge: door.hinge === 'start' ? 'end' : 'start',
              })
            }}
          >
            <FlipHorizontal2 data-icon="inline-start" />
            {sliding ? 'Swap ends' : 'Flip hinge'}
          </Button>
          <Button
            variant="outline"
            size="sm"
            aria-keyshortcuts="F"
            onClick={() => {
              api.getState().updateDoor(door.id, {
                side: door.side === 'left' ? 'right' : 'left',
              })
            }}
          >
            <FlipVertical2 data-icon="inline-start" />
            {sliding ? 'Swap sides' : 'Open other way'}
          </Button>
        </div>
        <p className="text-xs text-muted-foreground">
          Shortcuts: <kbd className="font-mono">F</kbd> opens the other way,{' '}
          <kbd className="font-mono">Shift F</kbd> moves the hinge.
        </p>
      </Section>
      <SelectionActions />
    </>
  )
}
