import { createStore, type StoreApi } from 'zustand/vanilla'
import {
  BASE_SCALE,
  DOOR_DEFAULTS,
  DUPLICATE_OFFSET,
  HISTORY_LIMIT,
  LIMITS,
  MAX_SCALE,
  MIN_SCALE,
  MIN_WALL_LENGTH,
  WALL_DEFAULTS,
  WINDOW_DEFAULTS,
} from '@/features/editor/constants'
import { getCatalogItem } from '@/features/editor/catalog/catalog'
import { isTextureFor } from '@/features/editor/materials/textures'
import type { EditorToolId } from '@/features/editor/tools'
import {
  boundaryCorners,
  clampDelta,
  fitFootprint,
  floorsFit,
  furniturePoints,
  staysInside,
  wallPoints,
} from '@/features/editor/utils/boundary'
import {
  FALLBACK_SIZE,
  furnitureCorners,
  normalizeDegrees,
  rotatePoint,
  sizeOf,
  type ResizeResult,
} from '@/features/editor/utils/furniture'
import {
  add,
  boundsOf,
  distance,
  dot,
  pointsEqual,
  scale as scaleVector,
  type Point,
} from '@/features/editor/utils/geometry'
import { createId, type EntityPrefix } from '@/features/editor/utils/ids'
import {
  clampOpeningOffset,
  normalizeOpenings,
  type OpeningPlacement,
} from '@/features/editor/utils/openings'
import {
  detectRooms,
  matchRoomShapes,
  reconcileRooms,
  type DetectedRoom,
} from '@/features/editor/utils/roomDetection'
import { DEFAULT_GRID_SIZE } from '@/features/editor/utils/units'
import {
  JOIN_TOLERANCE,
  moveJoinedEndpoint,
  rotateWalls,
  translateWalls,
  wallDirection,
  wallEnd,
  wallLength,
  wallStart,
  type WallEnd,
} from '@/features/editor/utils/walls'
import type { ImportedPlan } from '@/features/editor/import/buildImportedPlan'
import { FLOOR_NAME_MAX_LENGTH } from '@/lib/projects/schema'
import { defaultFloorName, emptyFloor, floorOf, planOf, withPlan } from '@/lib/projects/factory'
import type {
  Boundary,
  CostSettings,
  Door,
  Floor,
  FurnitureItem,
  PlanData,
  Project,
  ProjectData,
  Room,
  Underlay,
  Unit,
  Wall,
  WindowOpening,
} from '@/types/project'

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

/** screen = world × scale + (x, y). `scale` is pixels per meter. */
export interface Viewport {
  x: number
  y: number
  scale: number
}

export type ViewMode = '2d' | '3d' | 'walk'
export type EditorDialog = 'export' | 'snapshot' | 'home' | 'import' | 'costs'
export type TimeOfDay = 'day' | 'night'

export interface EditorSettings {
  /** Snap/grid step in meters. */
  gridSize: number
  snapToGrid: boolean
  snapToObjects: boolean
  showGrid: boolean
  /** 3D lighting. */
  timeOfDay: TimeOfDay
  /** 3D: also show the floors above the one being edited. */
  upperFloors: boolean
}

export interface SnapshotOptions {
  width: number
  height: number
}

/** Renders the current 3D view to a PNG; registered by the 3D view while it's open. */
export type Snapshotter = (options: SnapshotOptions) => Promise<Blob>

/** A wall chain being drawn: the next wall starts at `start`. */
export interface WallDraft {
  start: Point
  chainStart: Point
}

export interface Measurement {
  a: Point
  b: Point | null
}

export type SaveState = 'idle' | 'saving' | 'error'

export interface WallPatch {
  length?: number
  thickness?: number
  height?: number
  color?: string
  texture?: string | null
}

export type DoorPatch = Partial<Pick<Door, 'width' | 'type' | 'hinge' | 'side'>>
export type WindowPatch = Partial<Pick<WindowOpening, 'width' | 'height' | 'sillHeight'>>
export type RoomPatch = Partial<Pick<Room, 'floorColor' | 'floorTexture'>>

export type UnderlayPatch = Partial<Pick<Underlay, 'opacity' | 'visible'>>

/** A floor plan read from an image (see features/editor/import). Replaces the plan. */
export interface PlanImport {
  plan: ImportedPlan
  boundary: Boundary | null
  underlay: Underlay | null
}

/** Furniture edits; sizes are in meters (stored as a scale of the catalog size). */
export interface FurniturePatch {
  x?: number
  y?: number
  width?: number
  depth?: number
  height?: number
  rotation?: number
  color?: string | null
  texture?: string | null
}

/** An undo step: the whole project before a change, and the floor it was made on. */
export interface HistoryEntry {
  document: ProjectData
  floorId: string
}

export interface EditorState {
  projectId: string
  title: string
  /** The whole project (all floors) as it's saved. Every change goes through history. */
  document: ProjectData
  /** The floor being edited. */
  floorId: string
  /** The active floor's plan (a view of `document`); everything on the canvas works on this. */
  data: PlanData
  /** Geometry of each room (by room ID) on the active floor, derived from the walls. */
  roomShapes: ReadonlyMap<string, DetectedRoom>

  past: HistoryEntry[]
  future: HistoryEntry[]
  /** The plan at the start of an in-progress drag; non-null while dragging. */
  gestureBase: PlanData | null
  /** The project at the start of the drag (what undo returns to). */
  gestureDocument: ProjectData | null

  /** Increments on every data change; auto-save compares it with `savedRevision`. */
  revision: number
  savedRevision: number
  saveState: SaveState
  /** Bumped by requestSave() (e.g. "Retry" after a failed save). */
  saveRequest: number

  tool: EditorToolId
  selection: string[]
  viewMode: ViewMode
  viewport: Viewport
  /** The 2D view has been framed to the plan once (survives switching views). */
  framed: boolean
  /** Canvas size in screen pixels (for zoom buttons and fit). */
  canvasSize: { width: number; height: number }
  settings: EditorSettings
  draft: WallDraft | null
  measurement: Measurement | null
  renamingRoomId: string | null
  /** Open dialog, if any. */
  dialog: EditorDialog | null
  snapshotter: Snapshotter | null
  /** Bumped when an edit is refused because it would leave the home's boundary. */
  boundaryBlocked: number
}

export interface EditorActions {
  // History
  undo: () => void
  redo: () => void
  beginGesture: () => void
  endGesture: () => void
  cancelGesture: () => void

  // Tools & selection
  setTool: (tool: EditorToolId) => void
  setSelection: (ids: string[]) => void
  toggleSelection: (id: string) => void
  selectAll: () => void
  clearSelection: () => void

  // Walls
  startWall: (point: Point) => void
  extendWall: (point: Point) => void
  finishWall: () => void
  updateWall: (id: string, patch: WallPatch) => void

  // Openings
  addDoor: (placement: Pick<OpeningPlacement, 'wallId' | 'offset'>) => string | null
  addWindow: (placement: Pick<OpeningPlacement, 'wallId' | 'offset'>) => string | null
  updateDoor: (id: string, patch: DoorPatch) => void
  updateWindow: (id: string, patch: WindowPatch) => void
  /** Flips the hinge end or the opening side of every selected door. */
  flipSelectedDoors: (what: 'hinge' | 'side') => void

  // Furniture
  /** Places a catalog item centred on `point` and selects it. */
  addFurniture: (itemId: string, point: Point) => string | null
  updateFurniture: (id: string, patch: FurniturePatch) => void

  // Rooms
  renameRoom: (id: string, label: string) => void
  updateRoom: (id: string, patch: RoomPatch) => void
  openRoomDialog: (id: string) => void
  closeRoomDialog: () => void

  // Gesture-driven edits (call between beginGesture/endGesture)
  moveSelectionBy: (delta: Point) => void
  moveWallEndpoint: (wallId: string, end: WallEnd, point: Point) => void
  moveOpening: (id: string, placement: Pick<OpeningPlacement, 'wallId' | 'offset'>) => void
  resizeFurniture: (id: string, result: ResizeResult) => void
  rotateFurniture: (id: string, rotation: number) => void

  // Whole-selection commands
  deleteSelection: () => void
  duplicateSelection: () => void
  nudgeSelection: (delta: Point) => void
  /** Rotates selected furniture and walls (clockwise degrees) as one step. */
  rotateSelection: (degrees: number) => void

  // Floors
  /** Switches the floor being edited (not an undo step). */
  setActiveFloor: (floorId: string) => void
  /** Adds an empty floor on top and switches to it. */
  addFloor: () => string | null
  /** Copies the active floor's walls, doors, windows and room names to a new floor on top. */
  duplicateFloor: () => string | null
  renameFloor: (floorId: string, name: string) => void
  /** Deletes a floor (never the last one). */
  deleteFloor: (floorId: string) => void

  // Document settings
  setUnit: (unit: Unit) => void
  /** Prices for the cost estimate (null = defaults). */
  setCostSettings: (costs: CostSettings | null) => void
  /** Sets (or with null removes) the home's outer size. Refused if the plan doesn't fit. */
  setBoundary: (boundary: Boundary | null) => boolean
  /** Replaces the plan with one read from a floor plan image (one undo step). */
  importPlan: (input: PlanImport) => void
  /** Adds, replaces or (null) removes the tracing image without touching the plan. */
  setUnderlay: (underlay: Underlay | null) => void
  updateUnderlay: (patch: UnderlayPatch) => void

  // Viewport & settings
  setViewport: (viewport: Viewport) => void
  zoomAt: (screenPoint: Point, factor: number) => void
  /** Zooms around the canvas centre. */
  zoomBy: (factor: number) => void
  panBy: (dx: number, dy: number) => void
  fitToContent: (width: number, height: number) => void
  /** Fits using the current canvas size. */
  fitView: () => void
  setCanvasSize: (width: number, height: number) => void
  setSettings: (patch: Partial<EditorSettings>) => void
  setViewMode: (mode: ViewMode) => void
  openDialog: (dialog: EditorDialog) => void
  closeDialog: () => void
  setSnapshotter: (snapshotter: Snapshotter | null) => void

  // Measure tool
  setMeasurement: (measurement: Measurement | null) => void

  // Saving
  markSaving: () => void
  markSaved: (revision: number) => void
  markSaveError: () => void
  requestSave: () => void
}

export type EditorStore = EditorState & EditorActions
export type EditorStoreApi = StoreApi<EditorStore>

export interface CreateEditorStoreOptions {
  makeId?: (prefix: EntityPrefix) => string
  /** Open the home size dialog when the plan is empty and has no size yet. */
  promptSetup?: boolean
}

// ---------------------------------------------------------------------------
// Pure helpers
// ---------------------------------------------------------------------------

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value))

interface Derived {
  data: PlanData
  roomShapes: ReadonlyMap<string, DetectedRoom>
}

/**
 * Brings derived parts of the plan up to date: openings are kept on their
 * walls and rooms are re-detected (keeping names) when walls changed.
 */
function derive(
  next: PlanData,
  roomsBase: readonly Room[],
  reuse: Derived | null,
  makeId: (prefix: EntityPrefix) => string,
): Derived {
  const openings = normalizeOpenings(next)
  let rooms = next.rooms
  let roomShapes: ReadonlyMap<string, DetectedRoom>

  if (reuse?.data.walls === next.walls) {
    roomShapes = reuse.roomShapes
  } else {
    const detected = detectRooms(next.walls)
    rooms = reconcileRooms(roomsBase, detected, () => makeId('room'))
    roomShapes = matchRoomShapes(rooms, detected)
  }

  const unchanged =
    openings.doors === next.doors && openings.windows === next.windows && rooms === next.rooms
  return {
    data: unchanged ? next : { ...next, doors: openings.doors, windows: openings.windows, rooms },
    roomShapes,
  }
}

function allIds(data: PlanData): Set<string> {
  return new Set([
    ...data.walls.map((w) => w.id),
    ...data.doors.map((d) => d.id),
    ...data.windows.map((w) => w.id),
    ...data.rooms.map((r) => r.id),
    ...data.furniture.map((f) => f.id),
  ])
}

const SIZE_LIMITS = LIMITS.furnitureSize

/** Applies a furniture patch (sizes in meters → scale); returns the same item if nothing changed. */
function patchFurniture(item: FurnitureItem, patch: FurniturePatch): FurnitureItem {
  const base = getCatalogItem(item.itemId) ?? FALLBACK_SIZE
  const toScale = (value: number | undefined, size: number, current: number) =>
    value === undefined ? current : clamp(value, SIZE_LIMITS.min, SIZE_LIMITS.max) / size
  const scale = {
    x: toScale(patch.width, base.width, item.scale.x),
    y: toScale(patch.depth, base.depth, item.scale.y),
    z: toScale(patch.height, base.height, item.scale.z),
  }
  const rotation = patch.rotation === undefined ? item.rotation : normalizeDegrees(patch.rotation)
  const color = patch.color === undefined ? item.color : patch.color
  const texture =
    patch.texture === undefined
      ? item.texture
      : patch.texture && isTextureFor(patch.texture, 'furniture')
        ? patch.texture
        : null
  const x = patch.x ?? item.x
  const y = patch.y ?? item.y
  const same =
    x === item.x &&
    y === item.y &&
    rotation === item.rotation &&
    color === item.color &&
    texture === item.texture &&
    Math.abs(scale.x - item.scale.x) < 1e-9 &&
    Math.abs(scale.y - item.scale.y) < 1e-9 &&
    Math.abs(scale.z - item.scale.z) < 1e-9
  return same ? item : { ...item, x, y, rotation, color, texture, scale }
}

/** Corners and endpoints of everything on the plan (for framing). */
function planPoints(data: PlanData): Point[] {
  const points = [
    ...data.walls.flatMap((w) => [wallStart(w), wallEnd(w)]),
    ...data.furniture.flatMap((f) => furnitureCorners(f, sizeOf(f))),
    ...(data.boundary ? boundaryCorners(data.boundary) : []),
  ]
  // A tracing image alone (nothing drawn yet) is framed too.
  const { underlay } = data
  if (points.length === 0 && underlay?.visible) {
    points.push(
      { x: underlay.x, y: underlay.y },
      { x: underlay.x + underlay.width, y: underlay.y + underlay.height },
    )
  }
  return points
}

function isEmptyProject(data: ProjectData): boolean {
  return data.floors.every((floor) => floor.walls.length === 0 && floor.furniture.length === 0)
}

/** A copy of a floor's structure (walls, openings, room names) with new IDs. */
function copyFloorStructure(
  floor: Floor,
  id: string,
  name: string,
  makeId: (prefix: EntityPrefix) => string,
): Floor {
  const wallIds = new Map(floor.walls.map((w) => [w.id, makeId('wall')]))
  const newWallId = (old: string) => wallIds.get(old) ?? old
  return {
    ...emptyFloor(id, name),
    walls: floor.walls.map((w) => ({ ...w, id: newWallId(w.id) })),
    doors: floor.doors.map((d) => ({ ...d, id: makeId('door'), wallId: newWallId(d.wallId) })),
    windows: floor.windows.map((w) => ({
      ...w,
      id: makeId('window'),
      wallId: newWallId(w.wallId),
    })),
    rooms: floor.rooms.map((r) => ({
      ...r,
      id: makeId('room'),
      wallIds: r.wallIds.map(newWallId),
    })),
  }
}

function pruneSelection(selection: string[], data: PlanData): string[] {
  if (selection.length === 0) return selection
  const ids = allIds(data)
  const pruned = selection.filter((id) => ids.has(id))
  return pruned.length === selection.length ? selection : pruned
}

function pushPast(past: HistoryEntry[], entry: HistoryEntry): HistoryEntry[] {
  const next = [...past, entry]
  return next.length > HISTORY_LIMIT ? next.slice(next.length - HISTORY_LIMIT) : next
}

/** Updates one item by id; returns the original array when nothing changed. */
function replaceById<T extends { id: string }>(
  items: T[],
  id: string,
  update: (item: T) => T,
): T[] {
  const index = items.findIndex((item) => item.id === id)
  const current = items[index]
  if (current === undefined) return items
  const next = update(current)
  if (next === current) return items
  const result = [...items]
  result[index] = next
  return result
}

// ---------------------------------------------------------------------------
// Store
// ---------------------------------------------------------------------------

export function createEditorStore(
  project: Project,
  { makeId = createId, promptSetup = false }: CreateEditorStoreOptions = {},
): EditorStoreApi {
  const firstFloorId = (project.data.floors[0] as Floor).id
  const initialPlan = planOf(project.data, firstFloorId)
  const initial = derive(initialPlan, initialPlan.rooms, null, makeId)
  const initialDocument = withPlan(project.data, firstFloorId, initial.data)

  return createStore<EditorStore>()((set, get) => {
    const currentEntry = (floorId = get().floorId): HistoryEntry => ({
      document: get().document,
      floorId,
    })

    /** Applies a change to the active floor as one undoable step. */
    const commit = (recipe: (data: PlanData) => PlanData) => {
      const state = get()
      if (state.gestureBase) return
      const next = recipe(state.data)
      if (next === state.data) return
      if (!staysInside(next, state.data)) {
        set({ boundaryBlocked: state.boundaryBlocked + 1 })
        return
      }
      const derived = derive(next, state.data.rooms, state, makeId)
      set({
        data: derived.data,
        document: withPlan(state.document, state.floorId, derived.data),
        roomShapes: derived.roomShapes,
        past: pushPast(state.past, currentEntry()),
        future: [],
        revision: state.revision + 1,
        selection: pruneSelection(state.selection, derived.data),
      })
    }

    /** Applies a change relative to the drag's starting state (not recorded until endGesture). */
    const updateGesture = (recipe: (base: PlanData) => PlanData) => {
      const state = get()
      const base = state.gestureBase
      if (!base) return
      const next = recipe(base)
      // Outside the home: keep the last allowed state, so the drag stops at the edge.
      if (!staysInside(next, base)) return
      const derived = derive(next, base.rooms, state, makeId)
      if (derived.data === state.data) return
      set({
        data: derived.data,
        document: withPlan(state.document, state.floorId, derived.data),
        roomShapes: derived.roomShapes,
        revision: state.revision + 1,
      })
    }

    /** Shows `floorId` of `document` (re-deriving its rooms) along with `patch`. */
    const show = (document: ProjectData, floorId: string, patch: Partial<EditorState>) => {
      const state = get()
      const id = floorOf(document, floorId).id
      const sameFloor = id === state.floorId
      const plan = planOf(document, id)
      const derived = derive(plan, plan.rooms, sameFloor ? state : null, makeId)
      set({
        ...patch,
        document: withPlan(document, id, derived.data),
        floorId: id,
        data: derived.data,
        roomShapes: derived.roomShapes,
        revision: state.revision + 1,
        selection: sameFloor ? pruneSelection(state.selection, derived.data) : [],
        draft: null,
        ...(sameFloor ? {} : { measurement: null, renamingRoomId: null }),
      })
    }

    /** Applies a change to the whole project (floors, prices) as one undoable step. */
    const commitDocument = (
      recipe: (document: ProjectData) => ProjectData,
      floorId: (document: ProjectData) => string = () => get().floorId,
    ) => {
      const state = get()
      if (state.gestureBase) return
      const document = recipe(state.document)
      if (document === state.document) return
      show(document, floorId(document), {
        past: pushPast(state.past, currentEntry()),
        future: [],
      })
    }

    const newWall = (a: Point, b: Point): Wall => ({
      id: makeId('wall'),
      x1: a.x,
      y1: a.y,
      x2: b.x,
      y2: b.y,
      ...WALL_DEFAULTS,
    })

    const addOpening = (
      kind: 'door' | 'window',
      { wallId, offset }: Pick<OpeningPlacement, 'wallId' | 'offset'>,
    ): string | null => {
      const wall = get().data.walls.find((w) => w.id === wallId)
      if (!wall) return null
      const width = kind === 'door' ? DOOR_DEFAULTS.width : WINDOW_DEFAULTS.width
      const clamped = clampOpeningOffset(wallLength(wall), width, offset)
      if (clamped === null) return null
      const id = makeId(kind)
      commit((data) =>
        kind === 'door'
          ? { ...data, doors: [...data.doors, { id, wallId, offset: clamped, ...DOOR_DEFAULTS }] }
          : {
              ...data,
              windows: [...data.windows, { id, wallId, offset: clamped, ...WINDOW_DEFAULTS }],
            },
      )
      return id
    }

    /**
     * Moves selected walls (connected walls stretch) and slides lone selected
     * openings. Inside a home boundary the move is limited so everything
     * slides along the edge instead of stopping.
     */
    const translateSelection = (data: PlanData, requested: Point): PlanData => {
      const selected = new Set(get().selection)
      const wallIds = new Set(data.walls.filter((w) => selected.has(w.id)).map((w) => w.id))
      const delta = data.boundary
        ? clampDelta(
            [
              ...data.walls.filter((w) => wallIds.has(w.id)).flatMap(wallPoints),
              ...data.furniture.filter((f) => selected.has(f.id)).flatMap(furniturePoints),
            ],
            requested,
            data.boundary,
          )
        : requested
      const walls = translateWalls(data.walls, wallIds, delta)
      const wallsById = new Map(data.walls.map((w) => [w.id, w]))
      const slide = <T extends { id: string; wallId: string; offset: number }>(items: T[]): T[] => {
        const result: T[] = []
        let changed = 0
        for (const item of items) {
          const wall = wallsById.get(item.wallId)
          if (!selected.has(item.id) || wallIds.has(item.wallId) || !wall) {
            result.push(item)
          } else {
            changed += 1
            result.push({ ...item, offset: item.offset + dot(delta, wallDirection(wall)) })
          }
        }
        return changed > 0 ? result : items
      }
      const doors = slide(data.doors)
      const windows = slide(data.windows)
      const movesFurniture = data.furniture.some((f) => selected.has(f.id))
      const furniture = movesFurniture
        ? data.furniture.map((f) =>
            selected.has(f.id) ? { ...f, x: f.x + delta.x, y: f.y + delta.y } : f,
          )
        : data.furniture
      if (
        walls.every((w, i) => w === data.walls[i]) &&
        doors === data.doors &&
        windows === data.windows &&
        furniture === data.furniture
      )
        return data
      return { ...data, walls, doors, windows, furniture }
    }

    return {
      projectId: project.id,
      title: project.title,
      document: initialDocument,
      floorId: firstFloorId,
      data: initial.data,
      roomShapes: initial.roomShapes,
      past: [],
      future: [],
      gestureBase: null,
      gestureDocument: null,
      revision: 0,
      savedRevision: 0,
      saveState: 'idle',
      saveRequest: 0,
      tool: 'select',
      selection: [],
      viewMode: '2d',
      viewport: { x: 0, y: 0, scale: BASE_SCALE },
      framed: false,
      canvasSize: { width: 0, height: 0 },
      settings: {
        gridSize: DEFAULT_GRID_SIZE[project.data.unit],
        snapToGrid: true,
        snapToObjects: true,
        showGrid: true,
        timeOfDay: 'day',
        upperFloors: false,
      },
      draft: null,
      measurement: null,
      renamingRoomId: null,
      dialog: promptSetup && isEmptyProject(project.data) && !project.data.boundary ? 'home' : null,
      snapshotter: null,
      boundaryBlocked: 0,

      // ---- History ----
      // Undo and redo go to the floor where the change was made.
      undo: () => {
        const { past, future, gestureBase } = get()
        const previous = past.at(-1)
        if (gestureBase || !previous) return
        const redoEntry = currentEntry(previous.floorId)
        show(previous.document, previous.floorId, {
          past: past.slice(0, -1),
          future: [redoEntry, ...future],
        })
      },
      redo: () => {
        const { past, future, gestureBase } = get()
        const next = future[0]
        if (gestureBase || !next) return
        const undoEntry = currentEntry(next.floorId)
        show(next.document, next.floorId, {
          past: pushPast(past, undoEntry),
          future: future.slice(1),
        })
      },
      beginGesture: () => {
        if (!get().gestureBase) set({ gestureBase: get().data, gestureDocument: get().document })
      },
      endGesture: () => {
        const { gestureBase, gestureDocument, data, past, floorId } = get()
        if (!gestureBase || !gestureDocument) return
        set(
          data === gestureBase
            ? { gestureBase: null, gestureDocument: null }
            : {
                gestureBase: null,
                gestureDocument: null,
                past: pushPast(past, { document: gestureDocument, floorId }),
                future: [],
              },
        )
      },
      cancelGesture: () => {
        const { gestureBase, gestureDocument, floorId } = get()
        if (!gestureBase || !gestureDocument) return
        show(gestureDocument, floorId, { gestureBase: null, gestureDocument: null })
      },

      // ---- Tools & selection ----
      setTool: (tool) => {
        set({ tool, draft: null, measurement: null })
      },
      setSelection: (ids) => {
        set({ selection: ids })
      },
      toggleSelection: (id) => {
        const { selection } = get()
        set({
          selection: selection.includes(id)
            ? selection.filter((s) => s !== id)
            : [...selection, id],
        })
      },
      selectAll: () => {
        const { data } = get()
        set({
          selection: [...data.walls, ...data.doors, ...data.windows, ...data.furniture].map(
            (item) => item.id,
          ),
        })
      },
      clearSelection: () => {
        if (get().selection.length > 0) set({ selection: [] })
      },

      // ---- Walls ----
      startWall: (point) => {
        set({ draft: { start: point, chainStart: point } })
      },
      extendWall: (point) => {
        const { draft } = get()
        if (!draft) {
          set({ draft: { start: point, chainStart: point } })
          return
        }
        if (distance(draft.start, point) < MIN_WALL_LENGTH) return
        const before = get().data
        commit((data) => ({ ...data, walls: [...data.walls, newWall(draft.start, point)] }))
        // Refused (outside the home): keep drawing from the same point.
        if (get().data === before) return
        const closesLoop = pointsEqual(point, draft.chainStart, JOIN_TOLERANCE)
        set({ draft: closesLoop ? null : { start: point, chainStart: draft.chainStart } })
      },
      finishWall: () => {
        set({ draft: null })
      },
      updateWall: (id, patch) => {
        commit((data) => {
          const wall = data.walls.find((w) => w.id === id)
          if (!wall) return data
          let walls = data.walls
          if (patch.length !== undefined) {
            const length = clamp(patch.length, LIMITS.wallLength.min, LIMITS.wallLength.max)
            if (Math.abs(length - wallLength(wall)) > 1e-9) {
              const end = add(wallStart(wall), scaleVector(wallDirection(wall), length))
              walls = moveJoinedEndpoint(walls, id, 'end', end)
            }
          }
          const thickness =
            patch.thickness === undefined
              ? undefined
              : clamp(patch.thickness, LIMITS.wallThickness.min, LIMITS.wallThickness.max)
          const height =
            patch.height === undefined
              ? undefined
              : clamp(patch.height, LIMITS.wallHeight.min, LIMITS.wallHeight.max)
          const color = patch.color
          const texture =
            patch.texture === undefined
              ? undefined
              : patch.texture && isTextureFor(patch.texture, 'wall')
                ? patch.texture
                : null
          walls = replaceById(walls, id, (w) =>
            (thickness === undefined || thickness === w.thickness) &&
            (height === undefined || height === w.height) &&
            (color === undefined || color === w.color) &&
            (texture === undefined || texture === w.texture)
              ? w
              : {
                  ...w,
                  thickness: thickness ?? w.thickness,
                  height: height ?? w.height,
                  color: color ?? w.color,
                  texture: texture === undefined ? w.texture : texture,
                },
          )
          return walls === data.walls ? data : { ...data, walls }
        })
      },

      // ---- Openings ----
      addDoor: (placement) => addOpening('door', placement),
      addWindow: (placement) => addOpening('window', placement),
      updateDoor: (id, patch) => {
        commit((data) => {
          const doors = replaceById(data.doors, id, (door) => {
            const wall = data.walls.find((w) => w.id === door.wallId)
            const maxWidth = Math.min(LIMITS.doorWidth.max, wall ? wallLength(wall) : Infinity)
            const width =
              patch.width === undefined
                ? door.width
                : clamp(patch.width, LIMITS.doorWidth.min, maxWidth)
            const type = patch.type ?? door.type
            const hinge = patch.hinge ?? door.hinge
            const side = patch.side ?? door.side
            return width === door.width &&
              type === door.type &&
              hinge === door.hinge &&
              side === door.side
              ? door
              : { ...door, width, type, hinge, side }
          })
          return doors === data.doors ? data : { ...data, doors }
        })
      },
      updateWindow: (id, patch) => {
        commit((data) => {
          const windows = replaceById(data.windows, id, (win) => {
            const wall = data.walls.find((w) => w.id === win.wallId)
            const maxWidth = Math.min(LIMITS.windowWidth.max, wall ? wallLength(wall) : Infinity)
            const width =
              patch.width === undefined
                ? win.width
                : clamp(patch.width, LIMITS.windowWidth.min, maxWidth)
            const height =
              patch.height === undefined
                ? win.height
                : clamp(patch.height, LIMITS.windowHeight.min, LIMITS.windowHeight.max)
            const sillHeight =
              patch.sillHeight === undefined
                ? win.sillHeight
                : clamp(patch.sillHeight, LIMITS.sillHeight.min, LIMITS.sillHeight.max)
            return width === win.width && height === win.height && sillHeight === win.sillHeight
              ? win
              : { ...win, width, height, sillHeight }
          })
          return windows === data.windows ? data : { ...data, windows }
        })
      },

      flipSelectedDoors: (what) => {
        const selected = new Set(get().selection)
        commit((data) => {
          if (!data.doors.some((d) => selected.has(d.id))) return data
          return {
            ...data,
            doors: data.doors.map((door) => {
              if (!selected.has(door.id)) return door
              return what === 'hinge'
                ? { ...door, hinge: door.hinge === 'start' ? 'end' : 'start' }
                : { ...door, side: door.side === 'left' ? 'right' : 'left' }
            }),
          }
        })
      },

      // ---- Furniture ----
      addFurniture: (itemId, point) => {
        if (!getCatalogItem(itemId)) return null
        const id = makeId('item')
        const placed: FurnitureItem = {
          id,
          itemId,
          x: point.x,
          y: point.y,
          rotation: 0,
          scale: { x: 1, y: 1, z: 1 },
          color: null,
          texture: null,
        }
        // Inside a home boundary, nudge the item so all of it is inside.
        const { boundary } = get().data
        const item = boundary
          ? { ...placed, ...fitFootprint(placed, furniturePoints(placed), boundary) }
          : placed
        commit((data) => ({ ...data, furniture: [...data.furniture, item] }))
        if (!get().data.furniture.some((f) => f.id === id)) return null
        set({ selection: [id], tool: 'select', draft: null, measurement: null })
        return id
      },
      updateFurniture: (id, patch) => {
        commit((data) => {
          const furniture = replaceById(data.furniture, id, (item) => patchFurniture(item, patch))
          return furniture === data.furniture ? data : { ...data, furniture }
        })
      },

      // ---- Rooms ----
      renameRoom: (id, label) => {
        const trimmed = label.trim().slice(0, LIMITS.roomLabel.max)
        if (!trimmed) return
        commit((data) => {
          const rooms = replaceById(data.rooms, id, (room) =>
            room.label === trimmed ? room : { ...room, label: trimmed },
          )
          return rooms === data.rooms ? data : { ...data, rooms }
        })
      },
      updateRoom: (id, patch) => {
        commit((data) => {
          const rooms = replaceById(data.rooms, id, (room) => {
            const floorColor = patch.floorColor ?? room.floorColor
            const floorTexture =
              patch.floorTexture === undefined
                ? room.floorTexture
                : patch.floorTexture && isTextureFor(patch.floorTexture, 'floor')
                  ? patch.floorTexture
                  : null
            return floorColor === room.floorColor && floorTexture === room.floorTexture
              ? room
              : { ...room, floorColor, floorTexture }
          })
          return rooms === data.rooms ? data : { ...data, rooms }
        })
      },
      openRoomDialog: (id) => {
        set({ renamingRoomId: id, selection: [id] })
      },
      closeRoomDialog: () => {
        set({ renamingRoomId: null })
      },

      // ---- Gestures ----
      moveSelectionBy: (delta) => {
        updateGesture((base) => translateSelection(base, delta))
      },
      moveWallEndpoint: (wallId, end, point) => {
        updateGesture((base) => ({
          ...base,
          walls: moveJoinedEndpoint(base.walls, wallId, end, point),
        }))
      },
      moveOpening: (id, { wallId, offset }) => {
        updateGesture((base) => {
          const move = <T extends { id: string; wallId: string; offset: number }>(items: T[]) =>
            replaceById(items, id, (item) => ({ ...item, wallId, offset }))
          return { ...base, doors: move(base.doors), windows: move(base.windows) }
        })
      },
      resizeFurniture: (id, { x, y, width, depth }) => {
        updateGesture((base) => ({
          ...base,
          furniture: replaceById(base.furniture, id, (item) =>
            patchFurniture(item, { x, y, width, depth }),
          ),
        }))
      },
      rotateFurniture: (id, rotation) => {
        updateGesture((base) => ({
          ...base,
          furniture: replaceById(base.furniture, id, (item) => patchFurniture(item, { rotation })),
        }))
      },

      // ---- Selection commands ----
      deleteSelection: () => {
        const selected = new Set(get().selection)
        if (selected.size === 0) return
        commit((data) => {
          const walls = data.walls.filter((w) => !selected.has(w.id))
          const doors = data.doors.filter((d) => !selected.has(d.id))
          const windows = data.windows.filter((w) => !selected.has(w.id))
          const furniture = data.furniture.filter((f) => !selected.has(f.id))
          if (
            walls.length === data.walls.length &&
            doors.length === data.doors.length &&
            windows.length === data.windows.length &&
            furniture.length === data.furniture.length
          )
            return data
          return { ...data, walls, doors, windows, furniture }
        })
      },
      duplicateSelection: () => {
        const selected = new Set(get().selection)
        if (selected.size === 0) return
        const newSelection: string[] = []
        commit((data) => {
          const wallCopies = new Map<string, string>()
          const walls: Wall[] = []
          for (const wall of data.walls) {
            if (!selected.has(wall.id)) continue
            const id = makeId('wall')
            wallCopies.set(wall.id, id)
            newSelection.push(id)
            walls.push({
              ...wall,
              id,
              x1: wall.x1 + DUPLICATE_OFFSET,
              y1: wall.y1 + DUPLICATE_OFFSET,
              x2: wall.x2 + DUPLICATE_OFFSET,
              y2: wall.y2 + DUPLICATE_OFFSET,
            })
          }
          const wallsById = new Map(data.walls.map((w) => [w.id, w]))
          const copyOpenings = <
            T extends { id: string; wallId: string; offset: number; width: number },
          >(
            items: T[],
            prefix: 'door' | 'window',
          ): T[] => {
            const copies: T[] = []
            for (const item of items) {
              const copiedWall = wallCopies.get(item.wallId)
              if (copiedWall) {
                copies.push({ ...item, id: makeId(prefix), wallId: copiedWall })
              } else if (selected.has(item.id)) {
                // A lone opening: place the copy next to it on the same wall, if it fits.
                const wall = wallsById.get(item.wallId)
                const offset = item.offset + item.width + 0.1
                if (wall && offset + item.width / 2 <= wallLength(wall)) {
                  const id = makeId(prefix)
                  newSelection.push(id)
                  copies.push({ ...item, id, offset })
                }
              }
            }
            return copies
          }
          const doors = copyOpenings(data.doors, 'door')
          const windows = copyOpenings(data.windows, 'window')
          const furniture: FurnitureItem[] = []
          for (const item of data.furniture) {
            if (!selected.has(item.id)) continue
            const id = makeId('item')
            newSelection.push(id)
            furniture.push({
              ...item,
              id,
              x: item.x + DUPLICATE_OFFSET,
              y: item.y + DUPLICATE_OFFSET,
            })
          }
          if (
            walls.length === 0 &&
            doors.length === 0 &&
            windows.length === 0 &&
            furniture.length === 0
          )
            return data
          return {
            ...data,
            walls: [...data.walls, ...walls],
            doors: [...data.doors, ...doors],
            windows: [...data.windows, ...windows],
            furniture: [...data.furniture, ...furniture],
          }
        })
        if (newSelection.length > 0) set({ selection: newSelection })
      },
      nudgeSelection: (delta) => {
        commit((data) => translateSelection(data, delta))
      },
      rotateSelection: (degrees) => {
        const selected = new Set(get().selection)
        commit((data) => {
          const items = data.furniture.filter((f) => selected.has(f.id))
          const wallIds = new Set(data.walls.filter((w) => selected.has(w.id)).map((w) => w.id))
          if (items.length === 0 && wallIds.size === 0) return data
          // A single item turns in place; anything else turns around the selection's centre.
          const points = [
            ...data.walls
              .filter((w) => wallIds.has(w.id))
              .flatMap((w) => [wallStart(w), wallEnd(w)]),
            ...items.flatMap((f) => furnitureCorners(f, sizeOf(f))),
          ]
          const bounds = boundsOf(points)
          const center = { x: (bounds.minX + bounds.maxX) / 2, y: (bounds.minY + bounds.maxY) / 2 }
          const furniture = data.furniture.map((f) => {
            if (!selected.has(f.id)) return f
            const position = rotatePoint(f, center, degrees)
            return {
              ...f,
              x: position.x,
              y: position.y,
              rotation: normalizeDegrees(f.rotation + degrees),
            }
          })
          const walls =
            wallIds.size > 0 ? rotateWalls(data.walls, wallIds, center, degrees) : data.walls
          return { ...data, walls, furniture }
        })
      },

      // ---- Document settings ----
      setUnit: (unit) => {
        if (get().data.unit === unit) return
        commit((data) => ({ ...data, unit }))
        set({ settings: { ...get().settings, gridSize: DEFAULT_GRID_SIZE[unit] } })
      },

      setActiveFloor: (floorId) => {
        const state = get()
        if (floorId === state.floorId || state.gestureBase) return
        if (!state.document.floors.some((f) => f.id === floorId)) return
        const revision = state.revision
        show(state.document, floorId, {})
        // Only switching floors isn't an edit (unless re-deriving changed something).
        if (get().document === state.document) set({ revision })
      },
      addFloor: () => {
        const id = makeId('floor')
        commitDocument(
          (document) => ({
            ...document,
            floors: [...document.floors, emptyFloor(id, defaultFloorName(document.floors.length))],
          }),
          () => id,
        )
        return get().floorId === id ? id : null
      },
      duplicateFloor: () => {
        const id = makeId('floor')
        commitDocument(
          (document) => {
            const source = floorOf(document, get().floorId)
            const name = defaultFloorName(document.floors.length)
            return {
              ...document,
              floors: [...document.floors, copyFloorStructure(source, id, name, makeId)],
            }
          },
          () => id,
        )
        return get().floorId === id ? id : null
      },
      renameFloor: (floorId, name) => {
        const trimmed = name.trim().slice(0, FLOOR_NAME_MAX_LENGTH)
        if (!trimmed) return
        commitDocument((document) => {
          const floor = document.floors.find((f) => f.id === floorId)
          if (!floor || floor.name === trimmed) return document
          return {
            ...document,
            floors: document.floors.map((f) => (f.id === floorId ? { ...f, name: trimmed } : f)),
          }
        })
      },
      deleteFloor: (floorId) => {
        const { document, floorId: active } = get()
        const index = document.floors.findIndex((f) => f.id === floorId)
        if (index < 0 || document.floors.length <= 1) return
        commitDocument(
          (doc) => ({ ...doc, floors: doc.floors.filter((f) => f.id !== floorId) }),
          // Deleting the floor being edited moves to the one below it.
          (doc) => (floorId === active ? (doc.floors[Math.max(0, index - 1)] as Floor).id : active),
        )
      },
      setCostSettings: (costs) => {
        commitDocument((document) => (document.costs === costs ? document : { ...document, costs }))
      },
      setBoundary: (boundary) => {
        const current = get().data.boundary
        const same =
          boundary === current ||
          (boundary !== null &&
            current !== null &&
            boundary.x === current.x &&
            boundary.y === current.y &&
            boundary.width === current.width &&
            boundary.depth === current.depth)
        if (same) return true
        // The size is shared: every other floor has to fit as well.
        const { document, floorId } = get()
        if (
          boundary &&
          !floorsFit(
            document.floors.filter((f) => f.id !== floorId),
            boundary,
          )
        ) {
          set({ boundaryBlocked: get().boundaryBlocked + 1 })
          return false
        }
        commit((data) => ({ ...data, boundary }))
        return get().data.boundary === boundary
      },
      importPlan: ({ plan, boundary: requested, underlay }) => {
        // The size is shared by all floors; if the other floors don't fit it, there's no limit.
        const { document, floorId } = get()
        const others = document.floors.filter((f) => f.id !== floorId)
        const boundary = requested && !floorsFit(others, requested) ? null : requested
        const walls: Wall[] = plan.walls.map((wall) => ({
          id: makeId('wall'),
          ...WALL_DEFAULTS,
          ...wall,
        }))
        const wallId = (index: number) => walls[index]?.id ?? ''
        const doors: Door[] = plan.doors.map(({ wall, ...door }) => ({
          id: makeId('door'),
          wallId: wallId(wall),
          ...DOOR_DEFAULTS,
          ...door,
        }))
        const windows: WindowOpening[] = plan.windows.map(({ wall, ...win }) => ({
          id: makeId('window'),
          wallId: wallId(wall),
          ...WINDOW_DEFAULTS,
          ...win,
        }))
        commit((data) => ({
          ...data,
          walls,
          doors: doors.filter((d) => d.wallId),
          windows: windows.filter((w) => w.wallId),
          rooms: [],
          furniture: [],
          boundary,
          underlay,
        }))
        set({ selection: [], tool: 'select', draft: null, measurement: null })
        get().fitView()
      },
      updateUnderlay: (patch) => {
        commit((data) => {
          const { underlay } = data
          if (!underlay) return data
          const opacity =
            patch.opacity === undefined ? underlay.opacity : clamp(patch.opacity, 0, 1)
          const visible = patch.visible ?? underlay.visible
          return opacity === underlay.opacity && visible === underlay.visible
            ? data
            : { ...data, underlay: { ...underlay, opacity, visible } }
        })
      },
      setUnderlay: (underlay) => {
        commit((data) => (data.underlay === underlay ? data : { ...data, underlay }))
      },

      // ---- Viewport ----
      setViewport: (viewport) => {
        set({ viewport })
      },
      zoomAt: (screenPoint, factor) => {
        const { viewport } = get()
        const nextScale = clamp(viewport.scale * factor, MIN_SCALE, MAX_SCALE)
        const worldX = (screenPoint.x - viewport.x) / viewport.scale
        const worldY = (screenPoint.y - viewport.y) / viewport.scale
        set({
          viewport: {
            scale: nextScale,
            x: screenPoint.x - worldX * nextScale,
            y: screenPoint.y - worldY * nextScale,
          },
        })
      },
      zoomBy: (factor) => {
        const { width, height } = get().canvasSize
        get().zoomAt({ x: width / 2, y: height / 2 }, factor)
      },
      panBy: (dx, dy) => {
        const { viewport } = get()
        set({ viewport: { ...viewport, x: viewport.x + dx, y: viewport.y + dy } })
      },
      fitToContent: (width, height) => {
        const points = planPoints(get().data)
        if (points.length === 0) {
          set({ viewport: { x: width / 2, y: height / 2, scale: BASE_SCALE }, framed: true })
          return
        }
        const bounds = boundsOf(points)
        const padding = 64
        const contentWidth = Math.max(bounds.maxX - bounds.minX, 1)
        const contentHeight = Math.max(bounds.maxY - bounds.minY, 1)
        const nextScale = clamp(
          Math.min((width - padding * 2) / contentWidth, (height - padding * 2) / contentHeight),
          MIN_SCALE,
          BASE_SCALE * 4,
        )
        set({
          viewport: {
            scale: nextScale,
            x: width / 2 - ((bounds.minX + bounds.maxX) / 2) * nextScale,
            y: height / 2 - ((bounds.minY + bounds.maxY) / 2) * nextScale,
          },
          framed: true,
        })
      },
      fitView: () => {
        const { width, height } = get().canvasSize
        if (width > 0 && height > 0) get().fitToContent(width, height)
      },
      setCanvasSize: (width, height) => {
        const current = get().canvasSize
        if (current.width !== width || current.height !== height)
          set({ canvasSize: { width, height } })
      },
      setSettings: (patch) => {
        set({ settings: { ...get().settings, ...patch } })
      },
      setViewMode: (viewMode) => {
        if (get().viewMode === viewMode) return
        // Drawing state only makes sense in 2D.
        set({
          viewMode,
          draft: null,
          measurement: null,
          ...(viewMode === '2d' ? {} : { tool: 'select' }),
        })
      },
      openDialog: (dialog) => {
        // A 3D snapshot needs the 3D view.
        if (dialog === 'snapshot' && get().viewMode === '2d') get().setViewMode('3d')
        set({ dialog })
      },
      closeDialog: () => {
        set({ dialog: null })
      },
      setSnapshotter: (snapshotter) => {
        set({ snapshotter })
      },

      // ---- Measure ----
      setMeasurement: (measurement) => {
        set({ measurement })
      },

      // ---- Saving ----
      markSaving: () => {
        set({ saveState: 'saving' })
      },
      markSaved: (revision) => {
        set({ saveState: 'idle', savedRevision: Math.max(get().savedRevision, revision) })
      },
      markSaveError: () => {
        set({ saveState: 'error' })
      },
      requestSave: () => {
        set({ saveRequest: get().saveRequest + 1 })
      },
    }
  })
}
