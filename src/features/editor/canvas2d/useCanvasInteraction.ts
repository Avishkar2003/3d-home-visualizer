import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type DragEvent as ReactDragEvent,
  type MouseEvent as ReactMouseEvent,
  type PointerEvent as ReactPointerEvent,
  type RefObject,
} from 'react'
import { toast } from 'sonner'
import { useStore } from 'zustand'
import { FURNITURE_DRAG_TYPE, getDraggedCatalogItem } from '@/features/editor/catalog/catalogDrag'
import { getCatalogItem } from '@/features/editor/catalog/catalog'
import {
  DOOR_DEFAULTS,
  FURNITURE_SNAP_PX,
  HANDLE_RADIUS_PX,
  HIT_RADIUS_PX,
  OPENING_REACH_PX,
  ROTATE_HANDLE_OFFSET_PX,
  SNAP_RADIUS_PX,
  WINDOW_DEFAULTS,
} from '@/features/editor/constants'
import type { EditorStore, EditorStoreApi, Viewport } from '@/features/editor/store/editorStore'
import {
  selectFloorBelow,
  selectHandleFurnitureId,
  selectHandleWallId,
} from '@/features/editor/store/selectors'
import {
  boundaryGuides,
  clampToBoundary,
  fitFootprint,
  furniturePoints,
} from '@/features/editor/utils/boundary'
import {
  furnitureSize,
  resizeFromCorner,
  rotationTowards,
  sizeOf,
  snapFurnitureToWalls,
  snapRotation,
  type Corner,
  type FurnitureSize,
} from '@/features/editor/utils/furniture'
import {
  add,
  distance,
  pointInPolygon,
  pointsEqual,
  rectFromPoints,
  sub,
  type Point,
  type Rect,
} from '@/features/editor/utils/geometry'
import { hitTest, idsInRect, type HitTarget } from '@/features/editor/utils/hitTest'
import { findOpeningPlacement, type OpeningPlacement } from '@/features/editor/utils/openings'
import { snapPoint, snapToGrid, type SnapResult } from '@/features/editor/utils/snapping'
import {
  JOIN_TOLERANCE,
  wallEnd,
  wallEndpoint,
  wallStart,
  type WallEnd,
} from '@/features/editor/utils/walls'
import { isTypingTarget } from '@/lib/dom'
import type { FurnitureItem, Wall } from '@/types/project'

export interface InteractionOverlay {
  /** Snapped pointer (wall and measure tools). */
  pointer: SnapResult | null
  marquee: Rect | null
  hover: HitTarget | null
  openingPreview: { kind: 'door' | 'window'; placement: OpeningPlacement; wall: Wall } | null
  /** Library item being dragged over the canvas, where it would land. */
  furniturePreview: { itemId: string; point: Point } | null
}

type Gesture =
  | { type: 'none' }
  | { type: 'pan'; pointerId: number; startScreen: Point; startViewport: Viewport }
  | {
      type: 'marquee'
      pointerId: number
      start: Point
      startScreen: Point
      additive: boolean
      base: string[]
    }
  | {
      type: 'move'
      pointerId: number
      start: Point
      /** Moving exactly one furniture item: snaps it flush against walls. */
      item: { start: Point; rotation: number; size: FurnitureSize } | null
    }
  | {
      type: 'resize'
      pointerId: number
      id: string
      corner: Corner
      base: Pick<FurnitureItem, 'x' | 'y' | 'rotation'>
      size: FurnitureSize
    }
  | { type: 'rotate'; pointerId: number; id: string; center: Point }
  | {
      type: 'endpoint'
      pointerId: number
      wallId: string
      end: WallEnd
      anchor: Point
      exclude: Set<string>
    }
  | { type: 'opening'; pointerId: number; id: string; width: number }

const EMPTY_OVERLAY: InteractionOverlay = {
  pointer: null,
  marquee: null,
  hover: null,
  openingPreview: null,
  furniturePreview: null,
}

/** Marquee drags shorter than this (screen px) count as a click. */
const CLICK_SLOP_PX = 3

function sameHit(a: HitTarget | null, b: HitTarget | null): boolean {
  if (a === b) return true
  if (!a || !b) return false
  if (a.kind !== b.kind) return false
  if (a.kind === 'endpoint' && b.kind === 'endpoint')
    return a.wallId === b.wallId && a.end === b.end
  if (a.kind === 'resize' && b.kind === 'resize') return a.id === b.id && a.corner === b.corner
  return 'id' in a && 'id' in b && a.id === b.id
}

/** Resize cursor for a corner, accounting for the item's rotation. */
function resizeCursor(corner: Corner, rotation: number): string {
  const diagonal = corner % 2 === 0 ? 0 : 1
  const quarter = Math.round(rotation / 90) % 2
  return (diagonal + quarter) % 2 === 0 ? 'nwse-resize' : 'nesw-resize'
}

function sameSnap(a: SnapResult | null, b: SnapResult | null): boolean {
  if (a === b) return true
  if (!a || !b) return false
  return a.kind === b.kind && pointsEqual(a.point, b.point, 1e-9)
}

function roomAt(point: Point, state: EditorStore): string | null {
  let best: { id: string; area: number } | null = null
  for (const [id, shape] of state.roomShapes) {
    if (pointInPolygon(point, shape.polygon) && shape.grossArea < (best?.area ?? Infinity)) {
      best = { id, area: shape.grossArea }
    }
  }
  return best?.id ?? null
}

/**
 * Pointer/keyboard interaction for the plan canvas: a small state machine per
 * tool. All hit-testing is geometric (no Konva hit graph), so the canvas layers
 * can stay non-listening and fast.
 */
export function useCanvasInteraction(
  api: EditorStoreApi,
  containerRef: RefObject<HTMLDivElement | null>,
) {
  const gesture = useRef<Gesture>({ type: 'none' })
  const spaceHeld = useRef(false)
  // The overlay is tagged with the tool that produced it, so switching tools
  // hides stale previews without resetting state in an effect.
  const [overlayState, setOverlayState] = useState<{ tool: string; overlay: InteractionOverlay }>({
    tool: api.getState().tool,
    overlay: EMPTY_OVERLAY,
  })
  const [spaceDown, setSpaceDown] = useState(false)
  const [panning, setPanning] = useState(false)
  const tool = useStore(api, (state) => state.tool)
  const overlay = overlayState.tool === tool ? overlayState.overlay : EMPTY_OVERLAY

  // ---- Coordinate helpers ----
  const toScreen = useCallback(
    (event: { clientX: number; clientY: number }): Point => {
      const rect = containerRef.current?.getBoundingClientRect()
      return { x: event.clientX - (rect?.left ?? 0), y: event.clientY - (rect?.top ?? 0) }
    },
    [containerRef],
  )
  const toWorld = (screen: Point, viewport: Viewport): Point => ({
    x: (screen.x - viewport.x) / viewport.scale,
    y: (screen.y - viewport.y) / viewport.scale,
  })

  /**
   * Where a click lands for drawing: snapped to walls, the home's edges and
   * the grid. Wall points (`keepInside`) can't leave the home.
   */
  const snapFor = (
    world: Point,
    state: EditorStore,
    shift: boolean,
    anchor: Point | null,
    { exclude, keepInside = true }: { exclude?: ReadonlySet<string>; keepInside?: boolean } = {},
  ): SnapResult => {
    const { boundary } = state.data
    // Snap to this floor's walls, the home's edges and the walls of the floor below.
    const below = selectFloorBelow(state)?.walls ?? []
    const targets =
      boundary || below.length > 0
        ? [...state.data.walls, ...(boundary ? boundaryGuides(boundary) : []), ...below]
        : state.data.walls
    const snap = snapPoint(world, targets, {
      gridSize: state.settings.gridSize,
      snapToGrid: state.settings.snapToGrid,
      snapToObjects: state.settings.snapToObjects,
      tolerance: SNAP_RADIUS_PX / state.viewport.scale,
      anchor,
      constrainAngle: shift && anchor !== null,
      ...(exclude ? { excludeWallIds: exclude } : {}),
    })
    if (!boundary || !keepInside) return snap
    const point = clampToBoundary(snap.point, boundary)
    return pointsEqual(point, snap.point, 1e-9) ? snap : { point, kind: 'none' }
  }

  const hitFor = (world: Point, state: EditorStore) =>
    hitTest({
      data: state.data,
      roomShapes: state.roomShapes,
      point: world,
      tolerance: HIT_RADIUS_PX / state.viewport.scale,
      handleWallId: selectHandleWallId(state),
      handleRadius: HANDLE_RADIUS_PX / state.viewport.scale,
      handleFurnitureId: selectHandleFurnitureId(state),
      rotateHandleOffset: ROTATE_HANDLE_OFFSET_PX / state.viewport.scale,
    })

  const openingFor = (world: Point, state: EditorStore, width: number) =>
    findOpeningPlacement(
      world,
      state.data.walls,
      width,
      OPENING_REACH_PX / state.viewport.scale,
      state.settings.snapToGrid ? state.settings.gridSize : 0,
    )

  const patchOverlay = (patch: Partial<InteractionOverlay>) => {
    const currentTool = api.getState().tool
    setOverlayState((state) => {
      const current = state.tool === currentTool ? state.overlay : EMPTY_OVERLAY
      const next = { ...current, ...patch }
      const unchanged =
        state.tool === currentTool &&
        sameSnap(current.pointer, next.pointer) &&
        sameHit(current.hover, next.hover) &&
        current.marquee === next.marquee &&
        current.openingPreview?.placement.wallId === next.openingPreview?.placement.wallId &&
        current.openingPreview?.placement.offset === next.openingPreview?.placement.offset &&
        current.openingPreview?.kind === next.openingPreview?.kind &&
        current.furniturePreview?.itemId === next.furniturePreview?.itemId &&
        current.furniturePreview?.point.x === next.furniturePreview?.point.x &&
        current.furniturePreview?.point.y === next.furniturePreview?.point.y
      return unchanged ? state : { tool: currentTool, overlay: next }
    })
  }

  // ---- Wheel zoom (native listener: React's wheel handler is passive) ----
  useEffect(() => {
    const element = containerRef.current
    if (!element) return
    const onWheel = (event: WheelEvent) => {
      event.preventDefault()
      const delta = event.deltaMode === 1 ? event.deltaY * 16 : event.deltaY
      const intensity = event.ctrlKey ? 0.01 : 0.0015 // pinch-zoom arrives as ctrl+wheel
      api.getState().zoomAt(toScreen(event), Math.exp(-delta * intensity))
    }
    element.addEventListener('wheel', onWheel, { passive: false })
    return () => {
      element.removeEventListener('wheel', onWheel)
    }
  }, [api, containerRef, toScreen])

  // ---- Space to pan ----
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.code !== 'Space' || isTypingTarget(event.target)) return
      const target = event.target
      const onCanvas =
        target === document.body ||
        (target instanceof Node && (containerRef.current?.contains(target) ?? false))
      if (!onCanvas) return
      event.preventDefault()
      if (!spaceHeld.current) {
        spaceHeld.current = true
        setSpaceDown(true)
      }
    }
    const release = () => {
      spaceHeld.current = false
      setSpaceDown(false)
    }
    const onKeyUp = (event: KeyboardEvent) => {
      if (event.code === 'Space') release()
    }
    window.addEventListener('keydown', onKeyDown)
    window.addEventListener('keyup', onKeyUp)
    window.addEventListener('blur', release)
    return () => {
      window.removeEventListener('keydown', onKeyDown)
      window.removeEventListener('keyup', onKeyUp)
      window.removeEventListener('blur', release)
    }
  }, [containerRef])

  // ---- Pointer handlers ----
  const capture = (event: ReactPointerEvent<HTMLDivElement>) => {
    event.currentTarget.setPointerCapture(event.pointerId)
  }

  const onPointerDown = (event: ReactPointerEvent<HTMLDivElement>) => {
    const state = api.getState()
    const screen = toScreen(event)
    const world = toWorld(screen, state.viewport)
    containerRef.current?.focus({ preventScroll: true })

    if (event.button === 1 || (event.button === 0 && spaceHeld.current)) {
      event.preventDefault()
      gesture.current = {
        type: 'pan',
        pointerId: event.pointerId,
        startScreen: screen,
        startViewport: state.viewport,
      }
      setPanning(true)
      capture(event)
      return
    }
    if (event.button !== 0) return

    switch (state.tool) {
      case 'select': {
        const hit = hitFor(world, state)
        if (!hit) {
          if (!event.shiftKey) state.clearSelection()
          gesture.current = {
            type: 'marquee',
            pointerId: event.pointerId,
            start: world,
            startScreen: screen,
            additive: event.shiftKey,
            base: event.shiftKey ? state.selection : [],
          }
          capture(event)
          return
        }
        if (hit.kind === 'resize') {
          const item = state.data.furniture.find((f) => f.id === hit.id)
          if (!item) return
          state.beginGesture()
          gesture.current = {
            type: 'resize',
            pointerId: event.pointerId,
            id: item.id,
            corner: hit.corner,
            base: item,
            size: sizeOf(item),
          }
          capture(event)
          return
        }
        if (hit.kind === 'rotate') {
          const item = state.data.furniture.find((f) => f.id === hit.id)
          if (!item) return
          state.beginGesture()
          gesture.current = {
            type: 'rotate',
            pointerId: event.pointerId,
            id: item.id,
            center: { x: item.x, y: item.y },
          }
          capture(event)
          return
        }
        if (hit.kind === 'endpoint') {
          const wall = state.data.walls.find((w) => w.id === hit.wallId)
          if (!wall) return
          const point = wallEndpoint(wall, hit.end)
          const exclude = new Set(
            state.data.walls
              .filter(
                (w) =>
                  pointsEqual(wallStart(w), point, JOIN_TOLERANCE) ||
                  pointsEqual(wallEnd(w), point, JOIN_TOLERANCE),
              )
              .map((w) => w.id),
          )
          state.beginGesture()
          gesture.current = {
            type: 'endpoint',
            pointerId: event.pointerId,
            wallId: hit.wallId,
            end: hit.end,
            anchor: wallEndpoint(wall, hit.end === 'start' ? 'end' : 'start'),
            exclude,
          }
          capture(event)
          return
        }
        if (event.shiftKey) {
          state.toggleSelection(hit.id)
          return
        }
        if (hit.kind === 'room') {
          state.setSelection([hit.id])
          return
        }
        if (!state.selection.includes(hit.id)) state.setSelection([hit.id])
        state.beginGesture()
        const multiple = api.getState().selection.length > 1
        if (hit.kind === 'wall' || hit.kind === 'furniture' || multiple) {
          const item =
            hit.kind === 'furniture' && !multiple
              ? state.data.furniture.find((f) => f.id === hit.id)
              : undefined
          gesture.current = {
            type: 'move',
            pointerId: event.pointerId,
            start: world,
            item: item
              ? { start: { x: item.x, y: item.y }, rotation: item.rotation, size: sizeOf(item) }
              : null,
          }
        } else {
          const opening =
            hit.kind === 'door'
              ? state.data.doors.find((d) => d.id === hit.id)
              : state.data.windows.find((w) => w.id === hit.id)
          gesture.current = {
            type: 'opening',
            pointerId: event.pointerId,
            id: hit.id,
            width: opening?.width ?? DOOR_DEFAULTS.width,
          }
        }
        capture(event)
        return
      }

      case 'wall': {
        const snap = snapFor(world, state, event.shiftKey, state.draft?.start ?? null)
        if (state.draft) state.extendWall(snap.point)
        else state.startWall(snap.point)
        patchOverlay({ pointer: snap })
        return
      }

      case 'door':
      case 'window': {
        const width = state.tool === 'door' ? DOOR_DEFAULTS.width : WINDOW_DEFAULTS.width
        const placement = openingFor(world, state, width)
        const label = state.tool === 'door' ? 'door' : 'window'
        if (!placement) {
          toast.info(`Click on a wall to place a ${label}`, { id: 'opening-hint' })
          return
        }
        const id = state.tool === 'door' ? state.addDoor(placement) : state.addWindow(placement)
        if (!id) toast.info(`That wall is too short for a ${label}`, { id: 'opening-hint' })
        return
      }

      case 'room': {
        const roomId = roomAt(world, state)
        if (roomId) state.openRoomDialog(roomId)
        else toast.info('Click inside a closed room to name it', { id: 'room-hint' })
        return
      }

      case 'measure': {
        const current = state.measurement
        const anchor = current && !current.b ? current.a : null
        const point = snapFor(world, state, event.shiftKey, anchor, { keepInside: false }).point
        state.setMeasurement(anchor ? { a: anchor, b: point } : { a: point, b: null })
        return
      }
    }
  }

  const onPointerMove = (event: ReactPointerEvent<HTMLDivElement>) => {
    const state = api.getState()
    const screen = toScreen(event)
    const world = toWorld(screen, state.viewport)
    const current = gesture.current

    switch (current.type) {
      case 'pan':
        state.setViewport({
          ...current.startViewport,
          x: current.startViewport.x + screen.x - current.startScreen.x,
          y: current.startViewport.y + screen.y - current.startScreen.y,
        })
        return
      case 'marquee':
        if (distance(screen, current.startScreen) >= CLICK_SLOP_PX) {
          patchOverlay({ marquee: rectFromPoints(current.start, world) })
        }
        return
      case 'move': {
        const raw = sub(world, current.start)
        let delta = state.settings.snapToGrid ? snapToGrid(raw, state.settings.gridSize) : raw
        if (current.item && state.settings.snapToObjects && !event.altKey) {
          const target = add(current.item.start, delta)
          const snapped = snapFurnitureToWalls(
            { ...target, rotation: current.item.rotation },
            current.item.size,
            state.data.walls,
            FURNITURE_SNAP_PX / state.viewport.scale,
          )
          if (snapped.snapped) delta = sub(snapped, current.item.start)
        }
        state.moveSelectionBy(delta)
        return
      }
      case 'resize': {
        const step = state.settings.snapToGrid ? Math.min(0.05, state.settings.gridSize) : 0
        state.resizeFurniture(
          current.id,
          resizeFromCorner(current.base, current.size, current.corner, world, {
            step,
            keepAspect: event.shiftKey,
          }),
        )
        return
      }
      case 'rotate': {
        const angle = rotationTowards(current.center, world)
        state.rotateFurniture(current.id, snapRotation(angle, event.shiftKey ? 15 : 0))
        return
      }
      case 'endpoint': {
        const snap = snapFor(world, state, event.shiftKey, current.anchor, {
          exclude: current.exclude,
        })
        state.moveWallEndpoint(current.wallId, current.end, snap.point)
        patchOverlay({ pointer: snap })
        return
      }
      case 'opening': {
        const placement = openingFor(world, state, current.width)
        if (placement) state.moveOpening(current.id, placement)
        return
      }
      case 'none':
        break
    }

    // Hover feedback and previews.
    switch (state.tool) {
      case 'select':
        patchOverlay({ hover: hitFor(world, state) })
        return
      case 'wall':
      case 'measure': {
        const anchor =
          state.tool === 'wall'
            ? (state.draft?.start ?? null)
            : state.measurement && !state.measurement.b
              ? state.measurement.a
              : null
        patchOverlay({
          pointer: snapFor(world, state, event.shiftKey, anchor, {
            keepInside: state.tool === 'wall',
          }),
        })
        return
      }
      case 'door':
      case 'window': {
        const kind = state.tool
        const width = kind === 'door' ? DOOR_DEFAULTS.width : WINDOW_DEFAULTS.width
        const placement = openingFor(world, state, width)
        const wall = placement ? state.data.walls.find((w) => w.id === placement.wallId) : undefined
        patchOverlay({ openingPreview: placement && wall ? { kind, placement, wall } : null })
        return
      }
      case 'room': {
        const roomId = roomAt(world, state)
        patchOverlay({ hover: roomId ? { kind: 'room', id: roomId } : null })
        return
      }
    }
  }

  const finishGesture = (event: ReactPointerEvent<HTMLDivElement>, commit: boolean) => {
    const state = api.getState()
    const current = gesture.current
    if (current.type === 'none' || current.pointerId !== event.pointerId) return
    gesture.current = { type: 'none' }
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId)
    }

    switch (current.type) {
      case 'pan':
        setPanning(false)
        return
      case 'marquee': {
        const screen = toScreen(event)
        if (commit && distance(screen, current.startScreen) >= CLICK_SLOP_PX) {
          const rect = rectFromPoints(current.start, toWorld(screen, state.viewport))
          const ids = idsInRect(rect, state.data)
          state.setSelection(current.additive ? [...new Set([...current.base, ...ids])] : ids)
        }
        patchOverlay({ marquee: null })
        return
      }
      case 'move':
      case 'endpoint':
      case 'opening':
      case 'resize':
      case 'rotate':
        if (commit) state.endGesture()
        else state.cancelGesture()
        patchOverlay({ pointer: null })
        return
    }
  }

  const onPointerUp = (event: ReactPointerEvent<HTMLDivElement>) => {
    finishGesture(event, true)
  }

  const onPointerCancel = (event: ReactPointerEvent<HTMLDivElement>) => {
    finishGesture(event, false)
  }

  const onPointerLeave = () => {
    if (gesture.current.type === 'none') {
      patchOverlay({ hover: null, openingPreview: null, pointer: null })
    }
  }

  // ---- Drag and drop from the furniture library ----
  const isFurnitureDrag = (event: ReactDragEvent<HTMLDivElement>) =>
    event.dataTransfer.types.includes(FURNITURE_DRAG_TYPE)

  /** Where a dropped item lands: grid-snapped, then pulled flush against nearby walls. */
  const dropPoint = (event: ReactDragEvent<HTMLDivElement>, itemId: string): Point => {
    const state = api.getState()
    let point = toWorld(toScreen(event), state.viewport)
    if (state.settings.snapToGrid) point = snapToGrid(point, state.settings.gridSize)
    if (state.settings.snapToObjects) {
      const size = furnitureSize({ scale: { x: 1, y: 1, z: 1 } }, getCatalogItem(itemId))
      const snapped = snapFurnitureToWalls(
        { ...point, rotation: 0 },
        size,
        state.data.walls,
        FURNITURE_SNAP_PX / state.viewport.scale,
      )
      if (snapped.snapped) point = { x: snapped.x, y: snapped.y }
    }
    // Inside a home boundary the whole item has to fit (the store does the same).
    const { boundary } = state.data
    if (boundary) {
      const placed = { itemId, x: point.x, y: point.y, rotation: 0, scale: { x: 1, y: 1, z: 1 } }
      point = fitFootprint(
        point,
        furniturePoints({ ...placed, id: '', color: null, texture: null }),
        boundary,
      )
    }
    return point
  }

  const onDragOver = (event: ReactDragEvent<HTMLDivElement>) => {
    if (!isFurnitureDrag(event)) return
    event.preventDefault()
    event.dataTransfer.dropEffect = 'copy'
    const itemId = getDraggedCatalogItem()
    if (itemId) patchOverlay({ furniturePreview: { itemId, point: dropPoint(event, itemId) } })
  }

  const onDragLeave = () => {
    patchOverlay({ furniturePreview: null })
  }

  const onDrop = (event: ReactDragEvent<HTMLDivElement>) => {
    if (!isFurnitureDrag(event)) return
    event.preventDefault()
    patchOverlay({ furniturePreview: null })
    const itemId = event.dataTransfer.getData(FURNITURE_DRAG_TYPE) || getDraggedCatalogItem()
    if (!itemId) return
    api.getState().addFurniture(itemId, dropPoint(event, itemId))
    containerRef.current?.focus({ preventScroll: true })
  }

  const onDoubleClick = (event: ReactMouseEvent<HTMLDivElement>) => {
    const state = api.getState()
    if (state.tool === 'wall') {
      state.finishWall()
      return
    }
    if (state.tool === 'select') {
      const roomId = roomAt(toWorld(toScreen(event), state.viewport), state)
      const hit = hitFor(toWorld(toScreen(event), state.viewport), state)
      if (roomId && (!hit || hit.kind === 'room')) state.openRoomDialog(roomId)
    }
  }

  const onContextMenu = (event: ReactMouseEvent<HTMLDivElement>) => {
    event.preventDefault()
    const state = api.getState()
    if (state.tool === 'wall') state.finishWall()
    if (state.tool === 'measure') state.setMeasurement(null)
  }

  // ---- Cursor ----
  let cursor = 'default'
  if (panning) cursor = 'grabbing'
  else if (spaceDown) cursor = 'grab'
  else if (tool === 'wall' || tool === 'measure') cursor = 'crosshair'
  else if (tool === 'door' || tool === 'window')
    cursor = overlay.openingPreview ? 'copy' : 'not-allowed'
  else if (tool === 'room') cursor = overlay.hover ? 'pointer' : 'default'
  else if (overlay.hover?.kind === 'resize') {
    const hover = overlay.hover
    const rotation = api.getState().data.furniture.find((f) => f.id === hover.id)?.rotation ?? 0
    cursor = resizeCursor(hover.corner, rotation)
  } else if (overlay.hover?.kind === 'rotate') cursor = 'grab'
  else if (overlay.hover) cursor = overlay.hover.kind === 'room' ? 'pointer' : 'move'

  return {
    overlay,
    cursor,
    handlers: {
      onPointerDown,
      onPointerMove,
      onPointerUp,
      onPointerCancel,
      onPointerLeave,
      onDoubleClick,
      onContextMenu,
      onDragOver,
      onDragLeave,
      onDrop,
    },
  }
}
