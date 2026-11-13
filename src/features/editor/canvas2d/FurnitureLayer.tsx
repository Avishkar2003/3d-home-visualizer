import { memo, useMemo } from 'react'
import type { Context } from 'konva/lib/Context'
import { Group, Shape } from 'react-konva'
import { getCatalogItem, planSymbol } from '@/features/editor/catalog/catalog'
import { EDITOR_PALETTE, type CanvasPalette } from '@/features/editor/canvas2d/colors'
import { traceFurnitureShape } from '@/features/editor/canvas2d/symbolPaths'
import { surfaceColor } from '@/features/editor/materials/textures'
import { furnitureDrawOrder, sizeOf } from '@/features/editor/utils/furniture'
import type { FurnitureItem } from '@/types/project'

const UNKNOWN_FILL = '#737373'

interface FurnitureShapeProps {
  item: FurnitureItem
  /** Outline colour (selection/hover), or null. */
  outline: string | null
  /** One screen pixel in meters, for constant-width strokes. */
  pixel: number
  palette: CanvasPalette
  opacity?: number
}

/** A placed item as its top-down symbol, scaled and rotated. */
export const FurnitureShape = memo(function FurnitureShape({
  item,
  outline,
  pixel,
  palette,
  opacity = 1,
}: FurnitureShapeProps) {
  const catalog = getCatalogItem(item.itemId)
  const size = sizeOf(item)
  const primary = surfaceColor(item.color ?? catalog?.defaultColor ?? UNKNOWN_FILL, item.texture)
  const shapes = catalog ? planSymbol(catalog, primary) : null
  const sx = item.scale.x
  const sy = item.scale.y

  const draw = (context: Context) => {
    context.setAttr('lineWidth', pixel)
    context.setAttr('strokeStyle', palette.furnitureStroke)
    if (shapes) {
      for (const s of shapes) {
        traceFurnitureShape(
          context,
          s.kind,
          s.x * sx,
          s.y * sy,
          s.w * sx,
          s.d * sy,
          s.radius * Math.min(sx, sy),
        )
        context.setAttr('fillStyle', s.color)
        context.fill()
        context.stroke()
      }
    } else {
      // Unknown catalog item: a plain box so it can still be selected and deleted.
      traceFurnitureShape(context, 'rect', 0, 0, size.width, size.depth, 0)
      context.setAttr('fillStyle', UNKNOWN_FILL)
      context.fill()
      context.stroke()
    }
    if (outline) {
      context.setAttr('lineWidth', pixel * 2)
      context.setAttr('strokeStyle', outline)
      traceFurnitureShape(context, 'rect', 0, 0, size.width, size.depth, 0)
      context.stroke()
    }
  }

  return (
    <Shape
      x={item.x}
      y={item.y}
      rotation={item.rotation}
      sceneFunc={draw}
      opacity={palette.furnitureOpacity * opacity}
      perfectDrawEnabled={false}
      listening={false}
    />
  )
})

interface FurnitureLayerProps {
  furniture: readonly FurnitureItem[]
  selectedIds: ReadonlySet<string>
  hoveredId: string | null
  /** Zoom (pixels per meter). */
  scale: number
  palette?: CanvasPalette
}

export const FurnitureLayer = memo(function FurnitureLayer({
  furniture,
  selectedIds,
  hoveredId,
  scale,
  palette = EDITOR_PALETTE,
}: FurnitureLayerProps) {
  const ordered = useMemo(() => furnitureDrawOrder(furniture), [furniture])
  const pixel = 1 / scale
  return (
    <Group listening={false}>
      {ordered.map((item) => (
        <FurnitureShape
          key={item.id}
          item={item}
          outline={
            selectedIds.has(item.id)
              ? palette.selection
              : hoveredId === item.id
                ? palette.wallHover
                : null
          }
          pixel={pixel}
          palette={palette}
        />
      ))}
    </Group>
  )
})
