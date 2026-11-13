import { memo } from 'react'
import { Group, Line, Text } from 'react-konva'
import { EDITOR_PALETTE, type CanvasPalette } from '@/features/editor/canvas2d/colors'
import { flatten } from '@/features/editor/canvas2d/flatten'
import { surfaceColor } from '@/features/editor/materials/textures'
import { boundsOf } from '@/features/editor/utils/geometry'
import type { DetectedRoom } from '@/features/editor/utils/roomDetection'
import { formatArea } from '@/features/editor/utils/units'
import type { Room, Unit } from '@/types/project'

const LABEL_WIDTH_PX = 220
const NAME_SIZE_PX = 13
const AREA_SIZE_PX = 11
/** Rooms narrower than this on screen get no label (it would only overlap neighbours). */
const MIN_LABEL_WIDTH_PX = 36

interface RoomShapeProps {
  room: Room
  shape: DetectedRoom
  selected: boolean
  hovered: boolean
  unit: Unit
  scale: number
  palette: CanvasPalette
}

const RoomShape = memo(function RoomShape({
  room,
  shape,
  selected,
  hovered,
  unit,
  scale,
  palette,
}: RoomShapeProps) {
  // Fit the label to the room's on-screen width (with an ellipsis), or hide it.
  const bounds = boundsOf(shape.polygon)
  const widthPx = Math.min(LABEL_WIDTH_PX, (bounds.maxX - bounds.minX) * scale - 8)
  const showLabel = widthPx >= MIN_LABEL_WIDTH_PX
  const width = widthPx / scale
  const nameSize = NAME_SIZE_PX / scale
  const areaSize = AREA_SIZE_PX / scale
  const { x, y } = shape.labelPoint
  const points = flatten(shape.polygon)

  return (
    <Group listening={false}>
      {/* The floor's colour/material, faintly, so floor choices show on the plan. */}
      <Line
        points={points}
        closed
        fill={surfaceColor(room.floorColor, room.floorTexture)}
        opacity={palette.floorTint}
        perfectDrawEnabled={false}
      />
      <Line
        points={points}
        closed
        fill={selected ? palette.selectionSoft : hovered ? palette.roomFillHover : palette.roomFill}
        stroke={selected ? palette.selection : undefined}
        strokeWidth={selected ? 1.5 : 0}
        strokeScaleEnabled={false}
        perfectDrawEnabled={false}
      />
      {showLabel ? (
        <>
          <Text
            x={x - width / 2}
            y={y - nameSize * 1.15}
            width={width}
            align="center"
            text={room.label}
            fontSize={nameSize}
            fontStyle="600"
            fontFamily="Geist Variable, ui-sans-serif, system-ui, sans-serif"
            fill={palette.roomName}
            perfectDrawEnabled={false}
            wrap="none"
            ellipsis
          />
          <Text
            x={x - width / 2}
            y={y + areaSize * 0.15}
            width={width}
            align="center"
            text={formatArea(room.area, unit)}
            fontSize={areaSize}
            fontFamily="Geist Variable, ui-sans-serif, system-ui, sans-serif"
            fill={palette.roomArea}
            perfectDrawEnabled={false}
            wrap="none"
            ellipsis
          />
        </>
      ) : null}
    </Group>
  )
})

interface RoomsLayerProps {
  rooms: readonly Room[]
  roomShapes: ReadonlyMap<string, DetectedRoom>
  selectedIds: ReadonlySet<string>
  hoveredId: string | null
  unit: Unit
  scale: number
  palette?: CanvasPalette
}

export const RoomsLayer = memo(function RoomsLayer({
  rooms,
  roomShapes,
  selectedIds,
  hoveredId,
  unit,
  scale,
  palette = EDITOR_PALETTE,
}: RoomsLayerProps) {
  return (
    <Group listening={false}>
      {rooms.map((room) => {
        const shape = roomShapes.get(room.id)
        return shape ? (
          <RoomShape
            key={room.id}
            room={room}
            shape={shape}
            selected={selectedIds.has(room.id)}
            hovered={hoveredId === room.id}
            unit={unit}
            scale={scale}
            palette={palette}
          />
        ) : null
      })}
    </Group>
  )
})
