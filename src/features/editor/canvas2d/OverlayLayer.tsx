import { Circle, Group, Layer, Line, Rect } from 'react-konva'
import { CanvasLabel } from '@/features/editor/canvas2d/CanvasLabel'
import { CANVAS_COLORS, EDITOR_PALETTE } from '@/features/editor/canvas2d/colors'
import { flatten } from '@/features/editor/canvas2d/flatten'
import { FurnitureShape } from '@/features/editor/canvas2d/FurnitureLayer'
import { useLayerRedraw } from '@/features/editor/canvas2d/useLayerRedraw'
import { DoorSymbol, WindowSymbol } from '@/features/editor/canvas2d/OpeningSymbols'
import type { Measurement, WallDraft } from '@/features/editor/store/editorStore'
import {
  DOOR_DEFAULTS,
  HANDLE_RADIUS_PX,
  ROTATE_HANDLE_OFFSET_PX,
  WALL_DEFAULTS,
  WINDOW_DEFAULTS,
} from '@/features/editor/constants'
import {
  furnitureCorners,
  rotationHandlePoint,
  sizeOf,
  toWorld,
} from '@/features/editor/utils/furniture'
import {
  add,
  angleDegrees,
  distance,
  normalize,
  scale as scaleVector,
  sub,
  type Point,
  type Rect as WorldRect,
} from '@/features/editor/utils/geometry'
import type { OpeningPlacement } from '@/features/editor/utils/openings'
import type { SnapResult } from '@/features/editor/utils/snapping'
import { formatLength } from '@/features/editor/utils/units'
import { wallEnd, wallLength, wallSegmentOutline, wallStart } from '@/features/editor/utils/walls'
import type { FurnitureItem, Unit, Wall } from '@/types/project'

export interface OverlayProps {
  scale: number
  unit: Unit
  draft: WallDraft | null
  /** Snapped pointer position while drawing/measuring. */
  pointer: SnapResult | null
  marquee: WorldRect | null
  measurement: Measurement | null
  openingPreview: { kind: 'door' | 'window'; placement: OpeningPlacement; wall: Wall } | null
  handleWall: Wall | null
  /** Walls whose length labels should show (selected walls). */
  labelledWalls: readonly Wall[]
  /** Single selected furniture item: resize corners, rotate handle and size label. */
  handleFurniture: FurnitureItem | null
  /** Item being dragged in from the library. */
  furniturePreview: FurnitureItem | null
}

const SNAP_COLORS: Partial<Record<SnapResult['kind'], string>> = {
  endpoint: CANVAS_COLORS.snapEndpoint,
  wall: CANVAS_COLORS.snapWall,
  angle: CANVAS_COLORS.snapGrid,
}

/** Midpoint of a segment, nudged perpendicular so labels sit beside the line. */
function labelPoint(a: Point, b: Point, offset: number): Point {
  const mid = scaleVector(add(a, b), 0.5)
  const d = normalize(sub(b, a))
  return add(mid, scaleVector({ x: d.y, y: -d.x }, offset))
}

function Dimension({
  a,
  b,
  scale,
  unit,
  color,
}: {
  a: Point
  b: Point
  scale: number
  unit: Unit
  color: string
}) {
  const d = normalize(sub(b, a))
  const tick = scaleVector({ x: -d.y, y: d.x }, 5 / scale)
  return (
    <Group listening={false}>
      <Line
        points={flatten([a, b])}
        stroke={color}
        strokeWidth={1.5}
        dash={[6, 4]}
        strokeScaleEnabled={false}
      />
      <Line
        points={flatten([sub(a, tick), add(a, tick)])}
        stroke={color}
        strokeWidth={1.5}
        strokeScaleEnabled={false}
      />
      <Line
        points={flatten([sub(b, tick), add(b, tick)])}
        stroke={color}
        strokeWidth={1.5}
        strokeScaleEnabled={false}
      />
      <CanvasLabel
        at={labelPoint(a, b, 14 / scale)}
        text={formatLength(distance(a, b), unit)}
        scale={scale}
        color={color}
      />
    </Group>
  )
}

/** Resize corners, rotate handle and a size label for the selected furniture item. */
function FurnitureHandles({
  item,
  scale,
  unit,
}: {
  item: FurnitureItem
  scale: number
  unit: Unit
}) {
  const size = sizeOf(item)
  const radius = HANDLE_RADIUS_PX / scale
  const rotate = rotationHandlePoint(item, size, ROTATE_HANDLE_OFFSET_PX / scale)
  const backMiddle = toWorld(item, { x: 0, y: -size.depth / 2 })
  const label = toWorld(item, { x: 0, y: size.depth / 2 + 16 / scale })
  return (
    <Group listening={false}>
      <Line
        points={flatten([backMiddle, rotate])}
        stroke={CANVAS_COLORS.handleStroke}
        strokeWidth={1.5}
        strokeScaleEnabled={false}
      />
      <Circle
        x={rotate.x}
        y={rotate.y}
        radius={radius}
        fill={CANVAS_COLORS.handleStroke}
        stroke={CANVAS_COLORS.handleFill}
        strokeWidth={1.5}
        strokeScaleEnabled={false}
      />
      {furnitureCorners(item, size).map((corner, index) => (
        <Rect
          key={index}
          x={corner.x}
          y={corner.y}
          width={radius * 1.6}
          height={radius * 1.6}
          offsetX={radius * 0.8}
          offsetY={radius * 0.8}
          rotation={item.rotation}
          fill={CANVAS_COLORS.handleFill}
          stroke={CANVAS_COLORS.handleStroke}
          strokeWidth={2}
          strokeScaleEnabled={false}
        />
      ))}
      <CanvasLabel
        at={label}
        text={`${formatLength(size.width, unit)} × ${formatLength(size.depth, unit)}`}
        scale={scale}
      />
    </Group>
  )
}

/** Everything transient drawn above the plan: previews, handles, selection box, labels. */
export function OverlayLayer({
  scale,
  unit,
  draft,
  pointer,
  marquee,
  measurement,
  openingPreview,
  handleWall,
  labelledWalls,
  handleFurniture,
  furniturePreview,
}: OverlayProps) {
  const handleRadius = HANDLE_RADIUS_PX / scale
  // Overlay content comes and goes entirely (handles, previews), so redraw on
  // every change of what it shows.
  const layer = useLayerRedraw([
    scale,
    unit,
    draft,
    pointer,
    marquee,
    measurement,
    openingPreview,
    handleWall,
    labelledWalls,
    handleFurniture,
    furniturePreview,
  ])

  return (
    <Layer ref={layer} listening={false}>
      {furniturePreview ? (
        <FurnitureShape
          item={furniturePreview}
          outline={CANVAS_COLORS.ghost}
          pixel={1 / scale}
          palette={EDITOR_PALETTE}
          opacity={0.6}
        />
      ) : null}

      {handleFurniture ? (
        <FurnitureHandles item={handleFurniture} scale={scale} unit={unit} />
      ) : null}

      {labelledWalls.map((wall) => (
        <CanvasLabel
          key={wall.id}
          at={labelPoint(wallStart(wall), wallEnd(wall), wall.thickness / 2 + 12 / scale)}
          text={formatLength(wallLength(wall), unit)}
          scale={scale}
        />
      ))}

      {draft && pointer ? (
        <Group listening={false}>
          {distance(draft.start, pointer.point) > 1e-6 ? (
            <>
              <Line
                points={flatten(
                  wallSegmentOutline(
                    {
                      id: 'draft',
                      x1: draft.start.x,
                      y1: draft.start.y,
                      x2: pointer.point.x,
                      y2: pointer.point.y,
                      ...WALL_DEFAULTS,
                    },
                    0,
                    distance(draft.start, pointer.point),
                    false,
                    false,
                  ),
                )}
                closed
                fill={CANVAS_COLORS.draft}
                stroke={CANVAS_COLORS.draftOutline}
                strokeWidth={1}
                strokeScaleEnabled={false}
              />
              <CanvasLabel
                at={labelPoint(
                  draft.start,
                  pointer.point,
                  WALL_DEFAULTS.thickness / 2 + 14 / scale,
                )}
                text={`${formatLength(distance(draft.start, pointer.point), unit)} · ${Math.round(
                  angleDegrees(draft.start, pointer.point),
                ).toString()}°`}
                scale={scale}
              />
            </>
          ) : null}
          <Circle
            x={draft.chainStart.x}
            y={draft.chainStart.y}
            radius={4 / scale}
            fill={CANVAS_COLORS.draftOutline}
          />
        </Group>
      ) : null}

      {pointer && pointer.kind !== 'grid' && pointer.kind !== 'none' ? (
        <Circle
          x={pointer.point.x}
          y={pointer.point.y}
          radius={5 / scale}
          stroke={SNAP_COLORS[pointer.kind] ?? CANVAS_COLORS.snapGrid}
          strokeWidth={2}
          strokeScaleEnabled={false}
        />
      ) : null}
      {pointer && !draft && !measurement ? (
        <Circle
          x={pointer.point.x}
          y={pointer.point.y}
          radius={2.5 / scale}
          fill={CANVAS_COLORS.draftOutline}
        />
      ) : null}

      {openingPreview ? (
        openingPreview.kind === 'door' ? (
          <DoorSymbol
            wall={openingPreview.wall}
            door={{ ...DOOR_DEFAULTS, offset: openingPreview.placement.offset }}
            color={CANVAS_COLORS.ghost}
            opacity={0.9}
          />
        ) : (
          <WindowSymbol
            wall={openingPreview.wall}
            offset={openingPreview.placement.offset}
            width={WINDOW_DEFAULTS.width}
            color={CANVAS_COLORS.ghost}
            fill={CANVAS_COLORS.windowFill}
            opacity={0.9}
          />
        )
      ) : null}

      {measurement ? (
        <Dimension
          a={measurement.a}
          b={measurement.b ?? pointer?.point ?? measurement.a}
          scale={scale}
          unit={unit}
          color={CANVAS_COLORS.measure}
        />
      ) : null}

      {handleWall
        ? [wallStart(handleWall), wallEnd(handleWall)].map((p, index) => (
            <Circle
              key={index}
              x={p.x}
              y={p.y}
              radius={handleRadius}
              fill={CANVAS_COLORS.handleFill}
              stroke={CANVAS_COLORS.handleStroke}
              strokeWidth={2}
              strokeScaleEnabled={false}
            />
          ))
        : null}

      {marquee ? (
        <Rect
          x={marquee.minX}
          y={marquee.minY}
          width={marquee.maxX - marquee.minX}
          height={marquee.maxY - marquee.minY}
          fill={CANVAS_COLORS.selectionSoft}
          stroke={CANVAS_COLORS.selection}
          strokeWidth={1}
          dash={[4, 3]}
          strokeScaleEnabled={false}
        />
      ) : null}
    </Layer>
  )
}
