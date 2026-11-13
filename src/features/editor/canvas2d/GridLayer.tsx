import { memo } from 'react'
import type { Context } from 'konva/lib/Context'
import type { Shape as KonvaShape } from 'konva/lib/Shape'
import { Layer, Shape } from 'react-konva'
import { CANVAS_COLORS } from '@/features/editor/canvas2d/colors'
import type { Viewport } from '@/features/editor/store/editorStore'
import { majorGridSpacing } from '@/features/editor/utils/units'
import type { Unit } from '@/types/project'

interface GridLayerProps {
  viewport: Viewport
  width: number
  height: number
  gridSize: number
  unit: Unit
}

/** Lines closer than this on screen are skipped (too dense to be useful). */
const MIN_SPACING_PX = 8
const MAX_LINES = 1500

/** Draws all grid lines of one spacing as a single path (fast with hundreds of lines). */
function linesFunc(
  step: number,
  bounds: { minX: number; minY: number; maxX: number; maxY: number },
) {
  return (context: Context, shape: KonvaShape) => {
    const firstX = Math.ceil(bounds.minX / step)
    const lastX = Math.floor(bounds.maxX / step)
    const firstY = Math.ceil(bounds.minY / step)
    const lastY = Math.floor(bounds.maxY / step)
    if (lastX - firstX + lastY - firstY > MAX_LINES) return
    context.beginPath()
    for (let i = firstX; i <= lastX; i += 1) {
      context.moveTo(i * step, bounds.minY)
      context.lineTo(i * step, bounds.maxY)
    }
    for (let i = firstY; i <= lastY; i += 1) {
      context.moveTo(bounds.minX, i * step)
      context.lineTo(bounds.maxX, i * step)
    }
    context.strokeShape(shape)
  }
}

/** Drafting grid covering only the visible area, in world (meter) coordinates. */
export const GridLayer = memo(function GridLayer({
  viewport,
  width,
  height,
  gridSize,
  unit,
}: GridLayerProps) {
  const { x, y, scale } = viewport
  const bounds = {
    minX: -x / scale,
    minY: -y / scale,
    maxX: (width - x) / scale,
    maxY: (height - y) / scale,
  }

  let major = majorGridSpacing(gridSize, unit)
  while (major * scale < MIN_SPACING_PX) major *= 5
  const showMinor = gridSize * scale >= MIN_SPACING_PX

  const axes = (context: Context, shape: KonvaShape) => {
    context.beginPath()
    context.moveTo(0, bounds.minY)
    context.lineTo(0, bounds.maxY)
    context.moveTo(bounds.minX, 0)
    context.lineTo(bounds.maxX, 0)
    context.strokeShape(shape)
  }

  return (
    <Layer listening={false}>
      {showMinor ? (
        <Shape
          sceneFunc={linesFunc(gridSize, bounds)}
          stroke={CANVAS_COLORS.gridMinor}
          strokeWidth={1}
          strokeScaleEnabled={false}
          perfectDrawEnabled={false}
        />
      ) : null}
      <Shape
        sceneFunc={linesFunc(major, bounds)}
        stroke={CANVAS_COLORS.gridMajor}
        strokeWidth={1}
        strokeScaleEnabled={false}
        perfectDrawEnabled={false}
      />
      <Shape
        sceneFunc={axes}
        stroke={CANVAS_COLORS.axis}
        strokeWidth={1}
        strokeScaleEnabled={false}
        perfectDrawEnabled={false}
      />
    </Layer>
  )
})
