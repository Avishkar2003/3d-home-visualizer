import { LIMITS } from '@/features/editor/constants'
import { FLOOR_COLORS } from '@/features/editor/materials/palettes'
import { getTexture } from '@/features/editor/materials/textures'
import { ColorField } from '@/features/editor/panels/fields/ColorField'
import { MaterialPicker } from '@/features/editor/panels/fields/MaterialPicker'
import { TextField } from '@/features/editor/panels/fields/TextField'
import { Section } from '@/features/editor/panels/properties/Section'
import { useEditorStoreApi } from '@/features/editor/store/context'
import { formatArea } from '@/features/editor/utils/units'
import type { Room, Unit } from '@/types/project'

export function RoomProperties({ room, unit }: { room: Room; unit: Unit }) {
  const api = useEditorStoreApi()
  const texture = getTexture(room.floorTexture)
  const colorLocked = texture !== undefined && !texture.tintable
  return (
    <>
      <Section title="Room">
        <TextField
          id="room-name"
          label="Name"
          value={room.label}
          maxLength={LIMITS.roomLabel.max}
          onCommit={(label) => {
            api.getState().renameRoom(room.id, label)
          }}
        />
        <dl className="grid grid-cols-2 gap-2 text-sm">
          <div>
            <dt className="text-xs text-muted-foreground">Floor area</dt>
            <dd className="font-medium">{formatArea(room.area, unit)}</dd>
          </div>
          <div>
            <dt className="text-xs text-muted-foreground">Walls</dt>
            <dd className="font-medium">{room.wallIds.length}</dd>
          </div>
        </dl>
      </Section>
      <Section title="Floor">
        <MaterialPicker
          id="floor-material"
          label="Material"
          kind="floor"
          value={room.floorTexture}
          onChange={(floorTexture) => {
            api.getState().updateRoom(room.id, { floorTexture })
          }}
        />
        <ColorField
          id="floor-color"
          label="Colour"
          value={room.floorColor}
          swatches={FLOOR_COLORS}
          disabled={colorLocked}
          hint={colorLocked ? `${texture.name} has its own colour.` : undefined}
          onChange={(floorColor) => {
            api.getState().updateRoom(room.id, { floorColor })
          }}
        />
      </Section>
      <p className="p-3 text-xs text-muted-foreground">
        Rooms are detected from closed walls. Rename with a double-click on the plan.
      </p>
    </>
  )
}
