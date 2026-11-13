import { useEffect, useMemo, useRef } from 'react'
import { Layer, Stage } from 'react-konva'
import { useShallow } from 'zustand/react/shallow'
import { BoundaryLayer } from '@/features/editor/canvas2d/BoundaryLayer'
import { FurnitureLayer } from '@/features/editor/canvas2d/FurnitureLayer'
import { GhostFloorLayer } from '@/features/editor/canvas2d/GhostFloorLayer'
import { GridLayer } from '@/features/editor/canvas2d/GridLayer'
import { OpeningsLayer } from '@/features/editor/canvas2d/OpeningsLayer'
import { OverlayLayer } from '@/features/editor/canvas2d/OverlayLayer'
import { RoomsLayer } from '@/features/editor/canvas2d/RoomsLayer'
import { UnderlayLayer } from '@/features/editor/canvas2d/UnderlayLayer'
import { useCanvasInteraction } from '@/features/editor/canvas2d/useCanvasInteraction'
import { useLayerRedraw } from '@/features/editor/canvas2d/useLayerRedraw'
import { WallsLayer } from '@/features/editor/canvas2d/WallsLayer'
import { useEditorStore, useEditorStoreApi } from '@/features/editor/store/context'
import {
  selectFloorBelow,
  selectHandleFurnitureId,
  selectHandleWallId,
} from '@/features/editor/store/selectors'
import { useElementSize } from '@/hooks/useElementSize'
import type { FurnitureItem } from '@/types/project'

/** Max walls that get a floating length label at once (keeps big selections fast). */
const MAX_LENGTH_LABELS = 40

/** The 2D plan: Konva stage in world (meter) coordinates, driven by the editor store. */
export function PlanCanvas() {
  const api = useEditorStoreApi()
  const containerRef = useRef<HTMLDivElement>(null)
  const { width, height } = useElementSize(containerRef)
  const { viewport, data, roomShapes, selection, settings, draft, measurement, tool } =
    useEditorStore(
      useShallow((state) => ({
        viewport: state.viewport,
        data: state.data,
        roomShapes: state.roomShapes,
        selection: state.selection,
        settings: state.settings,
        draft: state.draft,
        measurement: state.measurement,
        tool: state.tool,
      })),
    )
  const handleWallId = useEditorStore(selectHandleWallId)
  const handleFurnitureId = useEditorStore(selectHandleFurnitureId)
  const floorBelow = useEditorStore(selectFloorBelow)
  const { overlay, cursor, handlers } = useCanvasInteraction(api, containerRef)

  useEffect(() => {
    api.getState().setCanvasSize(width, height)
  }, [api, width, height])

  // Frame the plan once per editor session, when the canvas first gets a size
  // (the flag lives in the store, so switching to 3D and back keeps the view).
  useEffect(() => {
    if (width === 0 || height === 0 || api.getState().framed) return
    api.getState().fitToContent(width, height)
  }, [api, width, height])

  const selectedIds = useMemo(() => new Set(selection), [selection])
  const hoveredId = overlay.hover && overlay.hover.kind !== 'endpoint' ? overlay.hover.id : null
  const handleFurniture = useMemo(
    () =>
      handleFurnitureId ? (data.furniture.find((f) => f.id === handleFurnitureId) ?? null) : null,
    [data.furniture, handleFurnitureId],
  )
  const preview = overlay.furniturePreview
  const furniturePreview = useMemo<FurnitureItem | null>(
    () =>
      preview
        ? {
            id: 'preview',
            itemId: preview.itemId,
            x: preview.point.x,
            y: preview.point.y,
            rotation: 0,
            scale: { x: 1, y: 1, z: 1 },
            color: null,
            texture: null,
          }
        : null,
    [preview],
  )
  const handleWall = useMemo(
    () => (handleWallId ? (data.walls.find((w) => w.id === handleWallId) ?? null) : null),
    [data.walls, handleWallId],
  )
  const labelledWalls = useMemo(
    () => data.walls.filter((w) => selectedIds.has(w.id)).slice(0, MAX_LENGTH_LABELS),
    [data.walls, selectedIds],
  )
  const showPointer = tool === 'wall' || tool === 'measure'
  const contentLayer = useLayerRedraw([data, roomShapes, selectedIds, hoveredId, viewport.scale])

  return (
    <div
      ref={containerRef}
      role="application"
      aria-label="Floor plan canvas"
      aria-describedby="canvas-hint"
      tabIndex={0}
      className="absolute inset-0 touch-none outline-none select-none"
      style={{ cursor }}
      {...handlers}
    >
      {width > 0 && height > 0 ? (
        <Stage
          width={width}
          height={height}
          x={viewport.x}
          y={viewport.y}
          scaleX={viewport.scale}
          scaleY={viewport.scale}
          listening={false}
        >
          {settings.showGrid ? (
            <GridLayer
              viewport={viewport}
              width={width}
              height={height}
              gridSize={settings.gridSize}
              unit={data.unit}
            />
          ) : null}
          {data.underlay?.visible ? <UnderlayLayer underlay={data.underlay} /> : null}
          {floorBelow && floorBelow.walls.length > 0 ? (
            <GhostFloorLayer walls={floorBelow.walls} />
          ) : null}
          {data.boundary ? (
            <BoundaryLayer
              boundary={data.boundary}
              viewport={viewport}
              width={width}
              height={height}
              unit={data.unit}
            />
          ) : null}
          <Layer ref={contentLayer} listening={false}>
            <RoomsLayer
              rooms={data.rooms}
              roomShapes={roomShapes}
              selectedIds={selectedIds}
              hoveredId={hoveredId}
              unit={data.unit}
              scale={viewport.scale}
            />
            <FurnitureLayer
              furniture={data.furniture}
              selectedIds={selectedIds}
              hoveredId={hoveredId}
              scale={viewport.scale}
            />
            <WallsLayer
              walls={data.walls}
              doors={data.doors}
              windows={data.windows}
              selectedIds={selectedIds}
              hoveredId={hoveredId}
            />
            <OpeningsLayer
              walls={data.walls}
              doors={data.doors}
              windows={data.windows}
              selectedIds={selectedIds}
              hoveredId={hoveredId}
            />
          </Layer>
          <OverlayLayer
            scale={viewport.scale}
            unit={data.unit}
            draft={draft}
            pointer={showPointer ? overlay.pointer : null}
            marquee={overlay.marquee}
            measurement={measurement}
            openingPreview={overlay.openingPreview}
            handleWall={handleWall}
            labelledWalls={labelledWalls}
            handleFurniture={handleFurniture}
            furniturePreview={furniturePreview}
          />
        </Stage>
      ) : null}
    </div>
  )
}
