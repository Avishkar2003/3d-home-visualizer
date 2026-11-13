import { LIMITS } from '@/features/editor/constants'
import { WALL_COLORS } from '@/features/editor/materials/palettes'
import { getTexture } from '@/features/editor/materials/textures'
import { ColorField } from '@/features/editor/panels/fields/ColorField'
import { LengthField } from '@/features/editor/panels/fields/LengthField'
import { MaterialPicker } from '@/features/editor/panels/fields/MaterialPicker'
import { Section } from '@/features/editor/panels/properties/Section'
import { SelectionActions } from '@/features/editor/panels/properties/SelectionActions'
import { useEditorStoreApi } from '@/features/editor/store/context'
import type { WallPatch } from '@/features/editor/store/editorStore'
import { wallLength } from '@/features/editor/utils/walls'
import type { Unit, Wall } from '@/types/project'

export function WallProperties({ wall, unit }: { wall: Wall; unit: Unit }) {
  const api = useEditorStoreApi()
  const update = (patch: WallPatch) => {
    api.getState().updateWall(wall.id, patch)
  }
  const texture = getTexture(wall.texture)
  const colorLocked = texture !== undefined && !texture.tintable

  return (
    <>
      <Section title="Dimensions">
        <LengthField
          id="wall-length"
          label="Length"
          value={wallLength(wall)}
          unit={unit}
          {...LIMITS.wallLength}
          onCommit={(length) => {
            update({ length })
          }}
        />
        <div className="grid grid-cols-2 gap-2">
          <LengthField
            id="wall-thickness"
            label="Thickness"
            value={wall.thickness}
            unit={unit}
            {...LIMITS.wallThickness}
            onCommit={(thickness) => {
              update({ thickness })
            }}
          />
          <LengthField
            id="wall-height"
            label="Height"
            value={wall.height}
            unit={unit}
            {...LIMITS.wallHeight}
            onCommit={(height) => {
              update({ height })
            }}
          />
        </div>
      </Section>
      <Section title="Finish">
        <MaterialPicker
          id="wall-material"
          label="Material"
          kind="wall"
          value={wall.texture}
          plainLabel="Paint"
          onChange={(textureId) => {
            update({ texture: textureId })
          }}
        />
        <ColorField
          id="wall-color"
          label="Paint colour"
          value={wall.color}
          swatches={WALL_COLORS}
          disabled={colorLocked}
          hint={colorLocked ? `${texture.name} has its own colour.` : undefined}
          onChange={(color) => {
            update({ color })
          }}
        />
      </Section>
      <SelectionActions />
    </>
  )
}
