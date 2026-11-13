import { getCatalogItem, isTintable } from '@/features/editor/catalog/catalog'
import { CATALOG_CATEGORIES } from '@/features/editor/catalog/types'
import { LIMITS } from '@/features/editor/constants'
import { FURNITURE_COLORS } from '@/features/editor/materials/palettes'
import { getTexture } from '@/features/editor/materials/textures'
import { AngleField } from '@/features/editor/panels/fields/AngleField'
import { ColorField } from '@/features/editor/panels/fields/ColorField'
import { LengthField } from '@/features/editor/panels/fields/LengthField'
import { MaterialPicker } from '@/features/editor/panels/fields/MaterialPicker'
import { Section } from '@/features/editor/panels/properties/Section'
import { SelectionActions } from '@/features/editor/panels/properties/SelectionActions'
import { useEditorStoreApi } from '@/features/editor/store/context'
import type { FurniturePatch } from '@/features/editor/store/editorStore'
import { sizeOf } from '@/features/editor/utils/furniture'
import { formatLength } from '@/features/editor/utils/units'
import type { FurnitureItem, Unit } from '@/types/project'

export function FurnitureProperties({ item, unit }: { item: FurnitureItem; unit: Unit }) {
  const api = useEditorStoreApi()
  const catalog = getCatalogItem(item.itemId)
  const size = sizeOf(item)
  const update = (patch: FurniturePatch) => {
    api.getState().updateFurniture(item.id, patch)
  }
  const texture = getTexture(item.texture)
  const colorLocked = texture !== undefined && !texture.tintable
  const resized = item.scale.x !== 1 || item.scale.y !== 1 || item.scale.z !== 1
  const category = CATALOG_CATEGORIES.find((c) => c.id === catalog?.category)?.label

  return (
    <>
      <Section title="Size">
        {catalog ? (
          <p className="text-xs text-muted-foreground">
            {category} · default {formatLength(catalog.width, unit)} ×{' '}
            {formatLength(catalog.depth, unit)}
          </p>
        ) : (
          <p className="text-xs text-muted-foreground">
            This item is no longer in the catalog; it shows as a box.
          </p>
        )}
        <div className="grid grid-cols-2 gap-2">
          <LengthField
            id="furniture-width"
            label="Width"
            value={size.width}
            unit={unit}
            {...LIMITS.furnitureSize}
            onCommit={(width) => {
              update({ width })
            }}
          />
          <LengthField
            id="furniture-depth"
            label="Depth"
            value={size.depth}
            unit={unit}
            {...LIMITS.furnitureSize}
            onCommit={(depth) => {
              update({ depth })
            }}
          />
          <LengthField
            id="furniture-height"
            label="Height"
            value={size.height}
            unit={unit}
            {...LIMITS.furnitureSize}
            onCommit={(height) => {
              update({ height })
            }}
          />
          <AngleField
            id="furniture-rotation"
            label="Rotation"
            value={item.rotation}
            onCommit={(rotation) => {
              update({ rotation })
            }}
          />
        </div>
        {resized && catalog ? (
          <button
            type="button"
            onClick={() => {
              update({ width: catalog.width, depth: catalog.depth, height: catalog.height })
            }}
            className="rounded text-xs text-muted-foreground underline-offset-2 outline-none hover:text-foreground hover:underline focus-visible:ring-2 focus-visible:ring-ring/50"
          >
            Reset to default size
          </button>
        ) : null}
      </Section>
      {catalog && isTintable(catalog) ? (
        <Section title="Finish">
          <MaterialPicker
            id="furniture-material"
            label="Material"
            kind="furniture"
            value={item.texture}
            plainLabel="Plain"
            onChange={(textureId) => {
              update({ texture: textureId })
            }}
          />
          <ColorField
            id="furniture-color"
            label="Colour"
            value={item.color ?? catalog.defaultColor}
            swatches={FURNITURE_COLORS}
            disabled={colorLocked}
            hint={colorLocked ? `${texture.name} has its own colour.` : undefined}
            onReset={
              item.color
                ? () => {
                    update({ color: null })
                  }
                : undefined
            }
            onChange={(color) => {
              update({ color })
            }}
          />
        </Section>
      ) : null}
      <SelectionActions />
    </>
  )
}
