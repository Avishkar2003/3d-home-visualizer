import { memo } from 'react'
import type { Context } from 'konva/lib/Context'
import type { Shape as KonvaShape } from 'konva/lib/Shape'
import { Layer, Shape } from 'react-konva'
import { CANVAS_COLORS } from '@/features/editor/canvas2d/colors'
import { wallDirection, wallLength } from '@/features/editor/utils/walls'
import type { Wall } from '@/types/project'

/**
 * The walls of the floor below, faint, so walls on this floor can be lined up
 * with them (they're also snap targets while drawing).
 */
export const GhostFloorLayer = memo(function GhostFloorLayer({
  walls,
}: {
  walls: readonly Wall[]
}) {
  const outlines = (context: Context, shape: KonvaShape) => {
    context.beginPath()
    for (const wall of walls) {
      if (wallLength(wall) < 1e-6) continue
      const d = wallDirection(wall)
      const nx = (-d.y * wall.thickness) / 2
      const ny = (d.x * wall.thickness) / 2
      context.moveTo(wall.x1 + nx, wall.y1 + ny)
      context.lineTo(wall.x2 + nx, wall.y2 + ny)
      context.lineTo(wall.x2 - nx, wall.y2 - ny)
      context.lineTo(wall.x1 - nx, wall.y1 - ny)
      context.closePath()
    }
    context.fillStrokeShape(shape)
  }
  return (
    <Layer listening={false}>
      <Shape
        sceneFunc={outlines}
        fill={CANVAS_COLORS.ghostFill}
        stroke={CANVAS_COLORS.ghostStroke}
        strokeWidth={1}
        strokeScaleEnabled={false}
        dash={[4, 3]}
        perfectDrawEnabled={false}
      />
    </Layer>
  )
})
