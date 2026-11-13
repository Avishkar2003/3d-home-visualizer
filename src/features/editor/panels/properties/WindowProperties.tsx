import { LIMITS } from '@/features/editor/constants'
import { LengthField } from '@/features/editor/panels/fields/LengthField'
import { Section } from '@/features/editor/panels/properties/Section'
import { SelectionActions } from '@/features/editor/panels/properties/SelectionActions'
import { useEditorStoreApi } from '@/features/editor/store/context'
import type { WindowPatch } from '@/features/editor/store/editorStore'
import type { Unit, WindowOpening } from '@/types/project'

export function WindowProperties({ win, unit }: { win: WindowOpening; unit: Unit }) {
  const api = useEditorStoreApi()
  const update = (patch: WindowPatch) => {
    api.getState().updateWindow(win.id, patch)
  }
  return (
    <>
      <Section title="Window">
        <LengthField
          id="window-width"
          label="Width"
          value={win.width}
          unit={unit}
          {...LIMITS.windowWidth}
          onCommit={(width) => {
            update({ width })
          }}
        />
        <div className="grid grid-cols-2 gap-2">
          <LengthField
            id="window-height"
            label="Height"
            value={win.height}
            unit={unit}
            {...LIMITS.windowHeight}
            onCommit={(height) => {
              update({ height })
            }}
          />
          <LengthField
            id="window-sill"
            label="Sill height"
            value={win.sillHeight}
            unit={unit}
            {...LIMITS.sillHeight}
            onCommit={(sillHeight) => {
              update({ sillHeight })
            }}
          />
        </div>
      </Section>
      <SelectionActions />
    </>
  )
}
