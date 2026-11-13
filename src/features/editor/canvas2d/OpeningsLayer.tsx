import { memo, useMemo } from 'react'
import { Group } from 'react-konva'
import { EDITOR_PALETTE, type CanvasPalette } from '@/features/editor/canvas2d/colors'
import { DoorSymbol, WindowSymbol } from '@/features/editor/canvas2d/OpeningSymbols'
import type { Door, Wall, WindowOpening } from '@/types/project'

interface OpeningsLayerProps {
  walls: readonly Wall[]
  doors: readonly Door[]
  windows: readonly WindowOpening[]
  selectedIds: ReadonlySet<string>
  hoveredId: string | null
  palette?: CanvasPalette
}

export const OpeningsLayer = memo(function OpeningsLayer({
  walls,
  doors,
  windows,
  selectedIds,
  hoveredId,
  palette = EDITOR_PALETTE,
}: OpeningsLayerProps) {
  const wallsById = useMemo(() => new Map(walls.map((wall) => [wall.id, wall])), [walls])
  const colorFor = (id: string, base: string) =>
    selectedIds.has(id) ? palette.selection : hoveredId === id ? palette.wallHover : base

  return (
    <Group listening={false}>
      {doors.map((door) => {
        const wall = wallsById.get(door.wallId)
        return wall ? (
          <DoorSymbol
            key={door.id}
            wall={wall}
            door={door}
            color={colorFor(door.id, palette.door)}
          />
        ) : null
      })}
      {windows.map((win) => {
        const wall = wallsById.get(win.wallId)
        return wall ? (
          <WindowSymbol
            key={win.id}
            wall={wall}
            offset={win.offset}
            width={win.width}
            color={colorFor(win.id, palette.window)}
            fill={palette.windowFill}
          />
        ) : null
      })}
    </Group>
  )
})
