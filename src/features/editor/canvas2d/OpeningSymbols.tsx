import { memo } from 'react'
import type { Context } from 'konva/lib/Context'
import type { Shape as KonvaShape } from 'konva/lib/Shape'
import { Group, Line, Shape } from 'react-konva'
import { flatten } from '@/features/editor/canvas2d/flatten'
import { traceDoorSymbol } from '@/features/editor/canvas2d/symbolPaths'
import { add, scale, sub } from '@/features/editor/utils/geometry'
import { openingSegment } from '@/features/editor/utils/openings'
import { wallNormal } from '@/features/editor/utils/walls'
import type { Door, Wall } from '@/types/project'

interface DoorSymbolProps {
  wall: Wall
  door: Pick<Door, 'offset' | 'width' | 'type' | 'hinge' | 'side'>
  color: string
  opacity?: number
}

/** Plan symbol for a door (see traceDoorSymbol). */
export const DoorSymbol = memo(function DoorSymbol({
  wall,
  door,
  color,
  opacity = 1,
}: DoorSymbolProps) {
  const draw = (context: Context, shape: KonvaShape) => {
    context.beginPath()
    traceDoorSymbol(context, wall, door)
    context.strokeShape(shape)
  }

  return (
    <Shape
      sceneFunc={draw}
      stroke={color}
      strokeWidth={1.5}
      strokeScaleEnabled={false}
      opacity={opacity}
      perfectDrawEnabled={false}
      listening={false}
    />
  )
})

interface WindowSymbolProps {
  wall: Wall
  offset: number
  width: number
  color: string
  fill: string
  opacity?: number
}

/** Plan symbol for a window: frame across the wall with a glass line. */
export const WindowSymbol = memo(function WindowSymbol({
  wall,
  offset,
  width,
  color,
  fill,
  opacity = 1,
}: WindowSymbolProps) {
  const { a, b } = openingSegment(wall, offset, width)
  const n = wallNormal(wall)
  const half = wall.thickness / 2
  const frame = [
    add(a, scale(n, half)),
    add(b, scale(n, half)),
    sub(b, scale(n, half)),
    sub(a, scale(n, half)),
  ]

  return (
    <Group opacity={opacity} listening={false}>
      <Line
        points={flatten(frame)}
        closed
        fill={fill}
        stroke={color}
        strokeWidth={1.5}
        strokeScaleEnabled={false}
        perfectDrawEnabled={false}
      />
      <Line
        points={flatten([a, b])}
        stroke={color}
        strokeWidth={1.5}
        strokeScaleEnabled={false}
        perfectDrawEnabled={false}
      />
    </Group>
  )
})
