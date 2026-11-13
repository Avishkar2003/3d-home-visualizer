import { SlidersHorizontal } from 'lucide-react'
import { useShallow } from 'zustand/react/shallow'
import { getCatalogItem } from '@/features/editor/catalog/catalog'
import { PanelHeader } from '@/features/editor/components/PanelHeader'
import { DoorProperties } from '@/features/editor/panels/properties/DoorProperties'
import { FurnitureProperties } from '@/features/editor/panels/properties/FurnitureProperties'
import { PlanSummary } from '@/features/editor/panels/properties/PlanSummary'
import { RoomProperties } from '@/features/editor/panels/properties/RoomProperties'
import { SelectionActions } from '@/features/editor/panels/properties/SelectionActions'
import { WallProperties } from '@/features/editor/panels/properties/WallProperties'
import { WindowProperties } from '@/features/editor/panels/properties/WindowProperties'
import { useEditorStore } from '@/features/editor/store/context'
import { selectSingleSelection, type SelectedObject } from '@/features/editor/store/selectors'

const TITLES = { wall: 'Wall', door: 'Door', window: 'Window', room: 'Room' } as const

function titleFor(selected: SelectedObject): string {
  if (selected.kind === 'furniture') {
    return getCatalogItem(selected.item.itemId)?.name ?? 'Furniture'
  }
  return TITLES[selected.kind]
}

/** Right sidebar: context-sensitive properties of the selection. */
export function PropertiesPanel() {
  const selected = useEditorStore(useShallow(selectSingleSelection))
  const count = useEditorStore((s) => s.selection.length)
  const unit = useEditorStore((s) => s.data.unit)

  const title = selected ? titleFor(selected) : count > 1 ? `${count} selected` : 'Properties'

  return (
    <aside
      aria-labelledby="properties-panel-title"
      className="flex min-h-0 flex-col overflow-y-auto border-l bg-card"
    >
      <PanelHeader id="properties-panel-title" icon={SlidersHorizontal} title={title} />
      {selected?.kind === 'wall' ? (
        <WallProperties wall={selected.item} unit={unit} />
      ) : selected?.kind === 'door' ? (
        <DoorProperties door={selected.item} unit={unit} />
      ) : selected?.kind === 'window' ? (
        <WindowProperties win={selected.item} unit={unit} />
      ) : selected?.kind === 'room' ? (
        <RoomProperties room={selected.item} unit={unit} />
      ) : selected?.kind === 'furniture' ? (
        <FurnitureProperties item={selected.item} unit={unit} />
      ) : count > 1 ? (
        <>
          <p className="p-3 text-sm text-muted-foreground">
            {count} objects selected. Drag any of them to move them together.
          </p>
          <SelectionActions />
        </>
      ) : (
        <PlanSummary />
      )}
    </aside>
  )
}
