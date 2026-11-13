import { memo } from 'react'
import type { Context } from 'konva/lib/Context'
import type { Shape as KonvaShape } from 'konva/lib/Shape'
import { Layer, Rect, Shape } from 'react-konva'
import { CanvasLabel } from '@/features/editor/canvas2d/CanvasLabel'
import { CANVAS_COLORS } from '@/features/editor/canvas2d/colors'
import type { Viewport } from '@/features/editor/store/editorStore'
import { boundaryRect } from '@/features/editor/utils/boundary'
import { formatLength } from '@/features/editor/utils/units'
import type { Boundary, Unit } from '@/types/project'

interface BoundaryLayerProps {
  boundary: Boundary
  viewport: Viewport
  width: number
  height: number
  unit: Unit
}

/**
 * The home's outer size: a dashed outline with its dimensions, and the area
 * outside it shaded (you can't draw there).
 */
export const BoundaryLayer = memo(function BoundaryLayer({
  boundary,
  viewport,
  width,
  height,
  unit,
}: BoundaryLayerProps) {
  const { x, y, scale } = viewport
  const r = boundaryRect(boundary)
  // The visible area, a little larger so the shade's edges never show.
  const view = {
    minX: Math.min(-x / scale, r.minX) - 1,
    minY: Math.min(-y / scale, r.minY) - 1,
    maxX: Math.max((width - x) / scale, r.maxX) + 1,
    maxY: Math.max((height - y) / scale, r.maxY) + 1,
  }

  // The visible area with the home cut out (drawn in the opposite winding).
  const shade = (context: Context, shape: KonvaShape) => {
    context.beginPath()
    context.moveTo(view.minX, view.minY)
    context.lineTo(view.maxX, view.minY)
    context.lineTo(view.maxX, view.maxY)
    context.lineTo(view.minX, view.maxY)
    context.closePath()
    context.moveTo(r.minX, r.minY)
    context.lineTo(r.minX, r.maxY)
    context.lineTo(r.maxX, r.maxY)
    context.lineTo(r.maxX, r.minY)
    context.closePath()
    context.fillShape(shape)
  }

  const widthText = formatLength(boundary.width, unit)
  const depthText = formatLength(boundary.depth, unit)
  return (
    <Layer listening={false}>
      <Shape sceneFunc={shade} fill={CANVAS_COLORS.outside} perfectDrawEnabled={false} />
      <Rect
        x={r.minX}
        y={r.minY}
        width={boundary.width}
        height={boundary.depth}
        stroke={CANVAS_COLORS.boundary}
        strokeWidth={1.5}
        strokeScaleEnabled={false}
        dash={[6 / scale, 4 / scale]}
        perfectDrawEnabled={false}
      />
      <CanvasLabel
        at={{ x: (r.minX + r.maxX) / 2, y: r.minY }}
        text={widthText}
        scale={scale}
        color={CANVAS_COLORS.boundaryLabel}
        offsetY={-18}
      />
      <CanvasLabel
        at={{ x: r.minX, y: (r.minY + r.maxY) / 2 }}
        text={depthText}
        scale={scale}
        color={CANVAS_COLORS.boundaryLabel}
        align="end"
        offsetX={-10}
      />
    </Layer>
  )
})
