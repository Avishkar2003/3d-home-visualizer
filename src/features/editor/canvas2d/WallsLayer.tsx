import { memo, useMemo } from 'react'
import { Group, Line } from 'react-konva'
import { EDITOR_PALETTE, type CanvasPalette } from '@/features/editor/canvas2d/colors'
import { flatten } from '@/features/editor/canvas2d/flatten'
import {
  computeWallJoins,
  wallLength,
  wallPieces,
  wallSegmentOutline,
} from '@/features/editor/utils/walls'
import type { Door, Wall, WindowOpening } from '@/types/project'

interface OpeningCut {
  offset: number
  width: number
}

const NO_OPENINGS: readonly OpeningCut[] = []

interface WallShapeProps {
  wall: Wall
  extendStart: boolean
  extendEnd: boolean
  openings: readonly OpeningCut[]
  fill: string
}

/** One wall drawn as solid pieces, with doors and windows cut out. */
const WallShape = memo(function WallShape({
  wall,
  extendStart,
  extendEnd,
  openings,
  fill,
}: WallShapeProps) {
  const length = wallLength(wall)
  const pieces = wallPieces(length, openings)

  return (
    <>
      {pieces.map((piece) => (
        <Line
          key={`${piece.from}-${piece.to}`}
          points={flatten(
            wallSegmentOutline(
              wall,
              piece.from,
              piece.to,
              extendStart && piece.from === 0,
              extendEnd && piece.to === length,
            ),
          )}
          closed
          fill={fill}
          perfectDrawEnabled={false}
          listening={false}
        />
      ))}
    </>
  )
})

interface WallsLayerProps {
  walls: readonly Wall[]
  doors: readonly Door[]
  windows: readonly WindowOpening[]
  selectedIds: ReadonlySet<string>
  hoveredId: string | null
  palette?: CanvasPalette
}

export const WallsLayer = memo(function WallsLayer({
  walls,
  doors,
  windows,
  selectedIds,
  hoveredId,
  palette = EDITOR_PALETTE,
}: WallsLayerProps) {
  const joins = useMemo(() => computeWallJoins(walls), [walls])
  const openingsByWall = useMemo(() => {
    const map = new Map<string, OpeningCut[]>()
    for (const opening of [...doors, ...windows]) {
      const list = map.get(opening.wallId) ?? []
      list.push(opening)
      map.set(opening.wallId, list)
    }
    return map
  }, [doors, windows])

  return (
    <Group listening={false}>
      {walls.map((wall) => {
        const join = joins.get(wall.id)
        return (
          <WallShape
            key={wall.id}
            wall={wall}
            extendStart={join?.start ?? false}
            extendEnd={join?.end ?? false}
            openings={openingsByWall.get(wall.id) ?? NO_OPENINGS}
            fill={
              selectedIds.has(wall.id)
                ? palette.selection
                : hoveredId === wall.id
                  ? palette.wallHover
                  : palette.wall
            }
          />
        )
      })}
    </Group>
  )
})
