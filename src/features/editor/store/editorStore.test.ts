import { beforeEach, describe, expect, it } from 'vitest'
import { BASE_SCALE, DUPLICATE_OFFSET, MIN_SCALE } from '@/features/editor/constants'
import { createEditorStore, type EditorStoreApi } from '@/features/editor/store/editorStore'
import {
  selectCanRedo,
  selectCanUndo,
  selectCanRotate,
  selectHandleFurnitureId,
  selectHandleWallId,
  selectSaveStatus,
  selectSingleSelection,
} from '@/features/editor/store/selectors'
import type { EntityPrefix } from '@/features/editor/utils/ids'
import { DEFAULT_GRID_SIZE } from '@/features/editor/utils/units'
import { singleFloorData } from '@/lib/projects/factory'
import { makeProject } from '@/test/fixtures'
import { door, furniture, rectangleWalls } from '@/test/plan'
import type { PlanData } from '@/types/project'

let counter = 0
const makeId = (prefix: EntityPrefix) => `${prefix}-${++counter}`

function storeWith(data: Partial<PlanData> = {}): EditorStoreApi {
  return createEditorStore(makeProject({ id: 'p1', data: singleFloorData(data) }), { makeId })
}

/** Draws a closed rectangle with the wall tool, clockwise from (x, y). */
function drawRectangle(store: EditorStoreApi, x: number, y: number, w: number, h: number) {
  const s = store.getState()
  s.startWall({ x, y })
  s.extendWall({ x: x + w, y })
  s.extendWall({ x: x + w, y: y + h })
  s.extendWall({ x, y: y + h })
  s.extendWall({ x, y })
}

beforeEach(() => {
  counter = 0
})

describe('drawing walls', () => {
  it('chains walls from click to click and closes the loop on the start point', () => {
    const store = storeWith()
    drawRectangle(store, 0, 0, 4, 3)
    const state = store.getState()

    expect(state.data.walls).toHaveLength(4)
    expect(state.data.walls[0]).toMatchObject({ x1: 0, y1: 0, x2: 4, y2: 0, thickness: 0.15 })
    expect(state.draft).toBeNull()
    expect(state.data.rooms).toHaveLength(1)
    expect(state.data.rooms[0]).toMatchObject({ label: 'Room 1' })
    expect(state.roomShapes.get(state.data.rooms[0]?.id ?? '')).toBeDefined()
  })

  it('ignores clicks too close to the previous point', () => {
    const store = storeWith()
    store.getState().startWall({ x: 0, y: 0 })
    store.getState().extendWall({ x: 0.01, y: 0 })
    expect(store.getState().data.walls).toHaveLength(0)
    expect(store.getState().draft).not.toBeNull()
  })

  it('finishWall stops the chain but keeps drawn walls', () => {
    const store = storeWith()
    store.getState().startWall({ x: 0, y: 0 })
    store.getState().extendWall({ x: 2, y: 0 })
    store.getState().finishWall()
    expect(store.getState().draft).toBeNull()
    expect(store.getState().data.walls).toHaveLength(1)
  })
})

describe('history', () => {
  it('undoes and redoes each committed wall', () => {
    const store = storeWith()
    drawRectangle(store, 0, 0, 4, 3)
    expect(selectCanUndo(store.getState())).toBe(true)

    store.getState().undo()
    expect(store.getState().data.walls).toHaveLength(3)
    expect(store.getState().data.rooms).toHaveLength(0)
    expect(selectCanRedo(store.getState())).toBe(true)

    store.getState().redo()
    expect(store.getState().data.walls).toHaveLength(4)
    expect(store.getState().data.rooms).toHaveLength(1)
  })

  it('a new change clears the redo stack', () => {
    const store = storeWith()
    drawRectangle(store, 0, 0, 4, 3)
    store.getState().undo()
    store.getState().startWall({ x: 10, y: 10 })
    store.getState().extendWall({ x: 12, y: 10 })
    expect(selectCanRedo(store.getState())).toBe(false)
  })

  it('records a drag as a single undo step', () => {
    const store = storeWith({ walls: rectangleWalls('r', 0, 0, 4, 3) })
    store.getState().setSelection(['r-top'])
    store.getState().beginGesture()
    store.getState().moveSelectionBy({ x: 0, y: -0.5 })
    store.getState().moveSelectionBy({ x: 0, y: -1 })
    store.getState().endGesture()

    expect(store.getState().data.walls.find((w) => w.id === 'r-top')).toMatchObject({
      y1: -1,
      y2: -1,
    })
    expect(store.getState().past).toHaveLength(1)

    store.getState().undo()
    expect(store.getState().data.walls.find((w) => w.id === 'r-top')).toMatchObject({
      y1: 0,
      y2: 0,
    })
  })

  it('a drag that changes nothing adds no history', () => {
    const store = storeWith({ walls: rectangleWalls('r', 0, 0, 4, 3) })
    store.getState().beginGesture()
    store.getState().endGesture()
    expect(store.getState().past).toHaveLength(0)
  })

  it('cancelGesture restores the pre-drag state', () => {
    const store = storeWith({ walls: rectangleWalls('r', 0, 0, 4, 3) })
    store.getState().beginGesture()
    store.getState().moveWallEndpoint('r-top', 'end', { x: 6, y: 0 })
    store.getState().cancelGesture()
    expect(store.getState().data.walls.find((w) => w.id === 'r-top')).toMatchObject({ x2: 4 })
    expect(store.getState().gestureBase).toBeNull()
  })

  it('ignores ordinary commits and undo while dragging', () => {
    const store = storeWith({ walls: rectangleWalls('r', 0, 0, 4, 3) })
    store.getState().beginGesture()
    store.getState().updateWall('r-top', { thickness: 0.3 })
    store.getState().undo()
    expect(store.getState().data.walls[0]?.thickness).toBe(0.2)
  })

  it('drops selected ids that no longer exist after undo', () => {
    const store = storeWith()
    drawRectangle(store, 0, 0, 4, 3)
    const lastWall = store.getState().data.walls.at(-1)?.id ?? ''
    store.getState().setSelection([lastWall])
    store.getState().undo()
    expect(store.getState().selection).toEqual([])
  })
})

describe('editing walls', () => {
  it('changes length by moving the end point, dragging joined corners along', () => {
    const store = storeWith({ walls: rectangleWalls('r', 0, 0, 4, 3) })
    store.getState().updateWall('r-top', { length: 5 })
    const walls = store.getState().data.walls
    expect(walls.find((w) => w.id === 'r-top')).toMatchObject({ x2: 5 })
    expect(walls.find((w) => w.id === 'r-right')).toMatchObject({ x1: 5, y1: 0 })
  })

  it('clamps thickness and height to sensible limits', () => {
    const store = storeWith({ walls: rectangleWalls('r', 0, 0, 4, 3) })
    store.getState().updateWall('r-top', { thickness: 5, height: 0.2 })
    expect(store.getState().data.walls[0]).toMatchObject({ thickness: 1, height: 1 })
  })

  it('moves an endpoint during a drag and updates rooms', () => {
    const store = storeWith({ walls: rectangleWalls('r', 0, 0, 4, 3, 0.2) })
    const before = store.getState().data.rooms[0]?.area ?? 0
    store.getState().beginGesture()
    store.getState().moveWallEndpoint('r-right', 'start', { x: 6, y: 0 })
    store.getState().moveWallEndpoint('r-right', 'end', { x: 6, y: 3 })
    store.getState().endGesture()
    const after = store.getState().data.rooms[0]
    expect(after?.area).toBeGreaterThan(before)
    expect(after?.label).toBe('Room 1')
  })
})

describe('doors and windows', () => {
  it('adds openings on walls, clamped to fit', () => {
    const store = storeWith({ walls: rectangleWalls('r', 0, 0, 4, 3) })
    const doorId = store.getState().addDoor({ wallId: 'r-top', offset: 0.1 })
    const windowId = store.getState().addWindow({ wallId: 'r-right', offset: 1.5 })
    const { doors, windows } = store.getState().data
    expect(doors).toEqual([
      {
        id: doorId,
        wallId: 'r-top',
        offset: 0.45,
        width: 0.9,
        type: 'single',
        hinge: 'start',
        side: 'left',
      },
    ])
    expect(windows[0]).toMatchObject({
      id: windowId,
      wallId: 'r-right',
      width: 1.2,
      sillHeight: 0.9,
    })
  })

  it('refuses openings on walls that are too short', () => {
    const store = storeWith({ walls: rectangleWalls('r', 0, 0, 0.5, 0.5) })
    expect(store.getState().addDoor({ wallId: 'r-top', offset: 0.25 })).toBeNull()
    expect(store.getState().data.doors).toEqual([])
  })

  it('updates door width (capped by the wall) and type', () => {
    const store = storeWith({ walls: rectangleWalls('r', 0, 0, 2, 3) })
    const id = store.getState().addDoor({ wallId: 'r-top', offset: 1 }) ?? ''
    store.getState().updateDoor(id, { width: 3, type: 'double' })
    expect(store.getState().data.doors[0]).toMatchObject({ width: 2, type: 'double' })
  })

  it('updates window dimensions with limits', () => {
    const store = storeWith({ walls: rectangleWalls('r', 0, 0, 4, 3) })
    const id = store.getState().addWindow({ wallId: 'r-top', offset: 2 }) ?? ''
    store.getState().updateWindow(id, { height: 1.5, sillHeight: -1 })
    expect(store.getState().data.windows[0]).toMatchObject({ height: 1.5, sillHeight: 0 })
  })

  it('moves an opening to another wall during a drag', () => {
    const store = storeWith({ walls: rectangleWalls('r', 0, 0, 4, 3) })
    const id = store.getState().addDoor({ wallId: 'r-top', offset: 2 }) ?? ''
    store.getState().beginGesture()
    store.getState().moveOpening(id, { wallId: 'r-left', offset: 1.5 })
    store.getState().endGesture()
    expect(store.getState().data.doors[0]).toMatchObject({ wallId: 'r-left', offset: 1.5 })
  })

  it('removes openings together with their wall', () => {
    const store = storeWith({ walls: rectangleWalls('r', 0, 0, 4, 3) })
    store.getState().addDoor({ wallId: 'r-top', offset: 2 })
    store.getState().setSelection(['r-top'])
    store.getState().deleteSelection()
    expect(store.getState().data.walls).toHaveLength(3)
    expect(store.getState().data.doors).toEqual([])
    expect(store.getState().data.rooms).toEqual([])
    expect(store.getState().selection).toEqual([])
  })

  it('slides a lone selected opening along its wall when nudged', () => {
    const store = storeWith({ walls: rectangleWalls('r', 0, 0, 4, 3) })
    const id = store.getState().addDoor({ wallId: 'r-top', offset: 2 }) ?? ''
    store.getState().setSelection([id])
    store.getState().nudgeSelection({ x: 0.5, y: 0 })
    expect(store.getState().data.doors[0]?.offset).toBeCloseTo(2.5)
  })
})

describe('duplicate', () => {
  it('copies walls with their openings, offset, and selects the copies', () => {
    const store = storeWith({ walls: rectangleWalls('r', 0, 0, 4, 3) })
    store.getState().addDoor({ wallId: 'r-top', offset: 2 })
    store.getState().setSelection(['r-top'])
    store.getState().duplicateSelection()

    const { walls, doors } = store.getState().data
    const copy = walls.at(-1)
    expect(walls).toHaveLength(5)
    expect(copy).toMatchObject({
      x1: DUPLICATE_OFFSET,
      y1: DUPLICATE_OFFSET,
      x2: 4 + DUPLICATE_OFFSET,
    })
    expect(doors).toHaveLength(2)
    expect(doors[1]?.wallId).toBe(copy?.id)
    expect(store.getState().selection).toEqual([copy?.id])
  })

  it('places a copy of a lone opening beside it', () => {
    const store = storeWith({ walls: rectangleWalls('r', 0, 0, 4, 3) })
    const id = store.getState().addDoor({ wallId: 'r-top', offset: 1 }) ?? ''
    store.getState().setSelection([id])
    store.getState().duplicateSelection()
    expect(store.getState().data.doors.map((d) => d.offset)).toEqual([1, 2])
  })
})

describe('rooms', () => {
  it('renames rooms and keeps the name when walls move', () => {
    const store = storeWith({ walls: rectangleWalls('r', 0, 0, 4, 3) })
    const roomId = store.getState().data.rooms[0]?.id ?? ''
    store.getState().renameRoom(roomId, '  Kitchen  ')
    expect(store.getState().data.rooms[0]?.label).toBe('Kitchen')

    store.getState().setSelection(['r-right'])
    store.getState().nudgeSelection({ x: 1, y: 0 })
    expect(store.getState().data.rooms[0]).toMatchObject({ id: roomId, label: 'Kitchen' })
  })

  it('ignores empty names', () => {
    const store = storeWith({ walls: rectangleWalls('r', 0, 0, 4, 3) })
    const roomId = store.getState().data.rooms[0]?.id ?? ''
    store.getState().renameRoom(roomId, '   ')
    expect(store.getState().data.rooms[0]?.label).toBe('Room 1')
  })

  it('tracks the room being renamed and selects it', () => {
    const store = storeWith({ walls: rectangleWalls('r', 0, 0, 4, 3) })
    const roomId = store.getState().data.rooms[0]?.id ?? ''
    store.getState().openRoomDialog(roomId)
    expect(store.getState().renamingRoomId).toBe(roomId)
    expect(selectSingleSelection(store.getState())?.kind).toBe('room')
  })
})

describe('selection', () => {
  it('selects all walls and openings, toggles, and clears', () => {
    const store = storeWith({ walls: rectangleWalls('r', 0, 0, 4, 3) })
    store.getState().selectAll()
    expect(store.getState().selection).toHaveLength(4)
    store.getState().toggleSelection('r-top')
    expect(store.getState().selection).not.toContain('r-top')
    store.getState().clearSelection()
    expect(store.getState().selection).toEqual([])
  })

  it('exposes endpoint handles only for a single selected wall', () => {
    const store = storeWith({ walls: rectangleWalls('r', 0, 0, 4, 3) })
    store.getState().setSelection(['r-top'])
    expect(selectHandleWallId(store.getState())).toBe('r-top')
    store.getState().setSelection(['r-top', 'r-left'])
    expect(selectHandleWallId(store.getState())).toBeNull()
  })
})

describe('units, viewport and saving', () => {
  it('switches units (undoable) and resets the grid step', () => {
    const store = storeWith()
    store.getState().setUnit('ft')
    expect(store.getState().data.unit).toBe('ft')
    expect(store.getState().settings.gridSize).toBe(DEFAULT_GRID_SIZE.ft)
    store.getState().undo()
    expect(store.getState().data.unit).toBe('m')
  })

  it('zooms around the pointer and clamps the scale', () => {
    const store = storeWith()
    store.getState().setViewport({ x: 0, y: 0, scale: BASE_SCALE })
    store.getState().zoomAt({ x: 100, y: 100 }, 2)
    expect(store.getState().viewport).toEqual({ x: -100, y: -100, scale: BASE_SCALE * 2 })
    store.getState().zoomAt({ x: 0, y: 0 }, 0.0001)
    expect(store.getState().viewport.scale).toBe(MIN_SCALE)
  })

  it('fits the drawing into the canvas', () => {
    const store = storeWith({ walls: rectangleWalls('r', 0, 0, 10, 5) })
    store.getState().fitToContent(1000, 600)
    const { x, y, scale } = store.getState().viewport
    // Centre of the plan (5, 2.5) maps to the canvas centre.
    expect(5 * scale + x).toBeCloseTo(500)
    expect(2.5 * scale + y).toBeCloseTo(300)
  })

  it('centres an empty plan at 100%', () => {
    const store = storeWith()
    store.getState().fitToContent(800, 600)
    expect(store.getState().viewport).toEqual({ x: 400, y: 300, scale: BASE_SCALE })
  })

  it('reports save status from revisions', () => {
    const store = storeWith()
    expect(selectSaveStatus(store.getState())).toBe('saved')
    drawRectangle(store, 0, 0, 4, 3)
    expect(selectSaveStatus(store.getState())).toBe('unsaved')
    store.getState().markSaving()
    expect(selectSaveStatus(store.getState())).toBe('saving')
    store.getState().markSaved(store.getState().revision)
    expect(selectSaveStatus(store.getState())).toBe('saved')
    store.getState().markSaveError()
    expect(selectSaveStatus(store.getState())).toBe('error')
  })
})

describe('furniture', () => {
  it('adds a catalog item, selects it and undoes in one step', () => {
    const store = storeWith()
    store.getState().setTool('wall')
    const id = store.getState().addFurniture('sofa-3', { x: 2, y: 1 })
    const state = store.getState()
    expect(state.data.furniture).toEqual([
      {
        id,
        itemId: 'sofa-3',
        x: 2,
        y: 1,
        rotation: 0,
        scale: { x: 1, y: 1, z: 1 },
        color: null,
        texture: null,
      },
    ])
    expect(state.selection).toEqual([id])
    expect(state.tool).toBe('select')
    expect(selectSingleSelection(state)?.kind).toBe('furniture')
    expect(selectHandleFurnitureId(state)).toBe(id)
    state.undo()
    expect(store.getState().data.furniture).toEqual([])
  })

  it('refuses unknown catalog items', () => {
    const store = storeWith()
    expect(store.getState().addFurniture('spaceship', { x: 0, y: 0 })).toBeNull()
    expect(store.getState().data.furniture).toEqual([])
  })

  it('stores sizes as a scale of the catalog size and clamps them', () => {
    const store = storeWith({ furniture: [furniture('s', 'sofa-3', 0, 0)] })
    store.getState().updateFurniture('s', { width: 4.2, height: 100, rotation: -90 })
    const item = store.getState().data.furniture[0]
    expect(item?.scale.x).toBeCloseTo(2) // 4.2 / 2.1
    expect(item?.scale.z).toBeCloseTo(20 / 0.85)
    expect(item?.rotation).toBe(270)
  })

  it('validates finishes and resets the colour', () => {
    const store = storeWith({ furniture: [furniture('s', 'sofa-3', 0, 0)] })
    store.getState().updateFurniture('s', { color: '#ff0000', texture: 'brick' })
    expect(store.getState().data.furniture[0]).toMatchObject({ color: '#ff0000', texture: null })
    store.getState().updateFurniture('s', { color: null, texture: 'leather' })
    expect(store.getState().data.furniture[0]).toMatchObject({ color: null, texture: 'leather' })
  })

  it('records a resize or rotate drag as one undo step', () => {
    const store = storeWith({ furniture: [furniture('s', 'sofa-3', 0, 0)] })
    const s = store.getState()
    s.beginGesture()
    s.resizeFurniture('s', { x: 0.5, y: 0, width: 3.1, depth: 0.92 })
    s.resizeFurniture('s', { x: 0.2, y: 0, width: 2.5, depth: 0.92 })
    s.endGesture()
    expect(store.getState().data.furniture[0]?.x).toBe(0.2)
    s.beginGesture()
    s.rotateFurniture('s', 45)
    s.endGesture()
    expect(store.getState().past).toHaveLength(2)
    store.getState().undo()
    expect(store.getState().data.furniture[0]?.rotation).toBe(0)
  })

  it('moves, duplicates, deletes and selects furniture with everything else', () => {
    const store = storeWith({
      walls: rectangleWalls('r', 0, 0, 4, 3),
      furniture: [furniture('s', 'armchair', 1, 1)],
    })
    store.getState().setSelection(['s'])
    store.getState().nudgeSelection({ x: 0.5, y: 0 })
    expect(store.getState().data.furniture[0]?.x).toBe(1.5)
    store.getState().duplicateSelection()
    const copy = store.getState().data.furniture[1]
    expect(copy).toMatchObject({ x: 1.5 + DUPLICATE_OFFSET, y: 1 + DUPLICATE_OFFSET })
    expect(store.getState().selection).toEqual([copy?.id])
    store.getState().deleteSelection()
    expect(store.getState().data.furniture).toHaveLength(1)
    store.getState().selectAll()
    expect(store.getState().selection).toContain('s')
  })
})

describe('rotateSelection', () => {
  it('turns a single item in place', () => {
    const store = storeWith({ furniture: [furniture('s', 'sofa-3', 1, 1, 350)] })
    store.getState().setSelection(['s'])
    expect(selectCanRotate(store.getState())).toBe(true)
    store.getState().rotateSelection(20)
    expect(store.getState().data.furniture[0]).toMatchObject({ x: 1, y: 1, rotation: 10 })
  })

  it('turns walls and furniture together around the selection centre', () => {
    const store = storeWith({
      walls: rectangleWalls('r', 0, 0, 4, 2),
      furniture: [furniture('s', 'armchair', 1, 1)],
    })
    store.getState().selectAll()
    store.getState().rotateSelection(90)
    const { walls, furniture: items, rooms } = store.getState().data
    // Centre (2, 1): the 4 × 2 room becomes 2 × 4.
    const xs = walls.flatMap((w) => [w.x1, w.x2])
    expect(Math.min(...xs)).toBeCloseTo(1)
    expect(Math.max(...xs)).toBeCloseTo(3)
    expect(items[0]?.x).toBeCloseTo(2)
    expect(items[0]?.y).toBeCloseTo(0)
    expect(items[0]?.rotation).toBe(90)
    expect(rooms).toHaveLength(1)
    expect(store.getState().past).toHaveLength(1)
  })

  it('does nothing without rotatable objects', () => {
    const store = storeWith({ walls: rectangleWalls('r', 0, 0, 4, 3) })
    store.getState().setSelection([store.getState().data.rooms[0]?.id ?? ''])
    expect(selectCanRotate(store.getState())).toBe(false)
    store.getState().rotateSelection(90)
    expect(store.getState().past).toHaveLength(0)
  })
})

describe('door swing', () => {
  it('flips the hinge and opening side of selected doors', () => {
    const store = storeWith({
      walls: rectangleWalls('r', 0, 0, 4, 3),
      doors: [door('d1', 'r-top', 1), door('d2', 'r-bottom', 2)],
    })
    store.getState().setSelection(['d1'])
    store.getState().flipSelectedDoors('side')
    store.getState().flipSelectedDoors('hinge')
    const [d1, d2] = store.getState().data.doors
    expect(d1).toMatchObject({ hinge: 'end', side: 'right' })
    expect(d2).toMatchObject({ hinge: 'start', side: 'left' })
    store.getState().updateDoor('d2', { side: 'right' })
    expect(store.getState().data.doors[1]?.side).toBe('right')
  })
})

describe('materials', () => {
  it('paints walls and validates wall textures', () => {
    const store = storeWith({ walls: rectangleWalls('r', 0, 0, 4, 3) })
    store.getState().updateWall('r-top', { color: '#336699', texture: 'brick' })
    expect(store.getState().data.walls[0]).toMatchObject({ color: '#336699', texture: 'brick' })
    store.getState().updateWall('r-top', { texture: 'carpet' })
    expect(store.getState().data.walls[0]?.texture).toBeNull()
  })

  it('sets floor colour and material, keeping rooms detected', () => {
    const store = storeWith({ walls: rectangleWalls('r', 0, 0, 4, 3) })
    const roomId = store.getState().data.rooms[0]?.id ?? ''
    store.getState().updateRoom(roomId, { floorTexture: 'oak', floorColor: '#ffffff' })
    expect(store.getState().data.rooms[0]).toMatchObject({
      floorTexture: 'oak',
      floorColor: '#ffffff',
    })
    store.getState().updateRoom(roomId, { floorTexture: 'brick' })
    expect(store.getState().data.rooms[0]?.floorTexture).toBeNull()
  })
})

describe('view mode', () => {
  it('switches views, dropping drawing state outside 2D', () => {
    const store = storeWith()
    store.getState().setTool('wall')
    store.getState().startWall({ x: 0, y: 0 })
    store.getState().setViewMode('3d')
    expect(store.getState()).toMatchObject({ viewMode: '3d', tool: 'select', draft: null })
    store.getState().setSettings({ timeOfDay: 'night' })
    expect(store.getState().settings.timeOfDay).toBe('night')
  })

  it('remembers that the 2D view was framed', () => {
    const store = storeWith({ furniture: [furniture('s', 'sofa-3', 10, 10)] })
    expect(store.getState().framed).toBe(false)
    store.getState().fitToContent(800, 600)
    const { viewport, framed } = store.getState()
    expect(framed).toBe(true)
    // The sofa (the only content) is centred.
    expect(viewport.x + 10 * viewport.scale).toBeCloseTo(400)
  })
})

describe('home boundary', () => {
  const HOME = { x: 0, y: 0, width: 10, depth: 8 }

  it('asks for a size when an empty project opens with promptSetup', () => {
    const empty = makeProject({ id: 'p1' })
    expect(createEditorStore(empty, { makeId, promptSetup: true }).getState().dialog).toBe('home')
    expect(createEditorStore(empty, { makeId }).getState().dialog).toBeNull()
    const sized = makeProject({ data: singleFloorData({ boundary: HOME }) })
    expect(createEditorStore(sized, { makeId, promptSetup: true }).getState().dialog).toBeNull()
  })

  it('sets and removes the size as undoable steps, ignoring no-op changes', () => {
    const store = storeWith()
    expect(store.getState().setBoundary(HOME)).toBe(true)
    expect(store.getState().data.boundary).toEqual(HOME)
    expect(store.getState().setBoundary({ ...HOME })).toBe(true)
    expect(store.getState().past).toHaveLength(1)
    store.getState().setBoundary(null)
    expect(store.getState().data.boundary).toBeNull()
    store.getState().undo()
    expect(store.getState().data.boundary).toEqual(HOME)
  })

  it('refuses a size that would leave part of the plan outside', () => {
    const store = storeWith({ walls: rectangleWalls('r', 0, 0, 12, 4) })
    expect(store.getState().setBoundary(HOME)).toBe(false)
    expect(store.getState().data.boundary).toBeNull()
    expect(store.getState().boundaryBlocked).toBe(1)
  })

  it('refuses walls drawn outside and counts the refusal', () => {
    const store = storeWith({ boundary: HOME })
    store.getState().startWall({ x: 2, y: 2 })
    store.getState().extendWall({ x: 12, y: 2 })
    expect(store.getState().data.walls).toHaveLength(0)
    expect(store.getState().boundaryBlocked).toBe(1)
    store.getState().extendWall({ x: 10, y: 2 })
    expect(store.getState().data.walls).toHaveLength(1)
  })

  it('slides moved walls and furniture along the edge instead of out', () => {
    const store = storeWith({ boundary: HOME, walls: rectangleWalls('r', 1, 1, 4, 3) })
    store.getState().selectAll()
    store.getState().nudgeSelection({ x: 20, y: 0.5 })
    const xs = store.getState().data.walls.flatMap((w) => [w.x1, w.x2])
    expect(Math.max(...xs)).toBeCloseTo(10)
    expect(Math.min(...store.getState().data.walls.flatMap((w) => [w.y1, w.y2]))).toBeCloseTo(1.5)
  })

  it('stops a drag at the last position inside', () => {
    const store = storeWith({ boundary: HOME, walls: rectangleWalls('r', 1, 1, 4, 3) })
    const first = store.getState().data.walls[0]
    store.getState().beginGesture()
    store.getState().moveWallEndpoint(first?.id ?? '', 'end', { x: 7, y: 1 })
    store.getState().moveWallEndpoint(first?.id ?? '', 'end', { x: 14, y: 1 })
    store.getState().endGesture()
    expect(store.getState().data.walls[0]).toMatchObject({ x2: 7 })
  })

  it('places new furniture fully inside, or not at all if it cannot fit', () => {
    const store = storeWith({ boundary: HOME })
    const id = store.getState().addFurniture('armchair', { x: 9.9, y: 7.9 })
    const placed = store.getState().data.furniture.find((f) => f.id === id)
    expect(placed?.x ?? 99).toBeLessThan(9.9)
    expect(placed?.y ?? 99).toBeLessThan(7.9)

    const tiny = storeWith({ boundary: { x: 0, y: 0, width: 1, depth: 1 } })
    expect(tiny.getState().addFurniture('sofa-3', { x: 0.5, y: 0.5 })).toBeNull()
    expect(tiny.getState().data.furniture).toHaveLength(0)
  })
})

describe('importing a plan', () => {
  const underlay = {
    src: 'data:image/webp;base64,AAAA',
    x: -1,
    y: -1,
    width: 12,
    height: 10,
    opacity: 0.5,
    visible: true,
  }
  const plan = {
    walls: [
      { x1: 0, y1: 0, x2: 6, y2: 0, thickness: 0.2 },
      { x1: 6, y1: 0, x2: 6, y2: 4, thickness: 0.2 },
      { x1: 6, y1: 4, x2: 0, y2: 4, thickness: 0.2 },
      { x1: 0, y1: 4, x2: 0, y2: 0, thickness: 0.2 },
    ],
    doors: [
      {
        wall: 0,
        offset: 2,
        width: 0.9,
        type: 'single' as const,
        hinge: 'end' as const,
        side: 'right' as const,
      },
    ],
    windows: [{ wall: 2, offset: 3, width: 1.5 }],
  }

  it('replaces the plan in one undoable step, with defaults and detected rooms', () => {
    const store = storeWith({
      walls: rectangleWalls('old', 20, 20, 2, 2),
      furniture: [furniture('f1', 'armchair', 21, 21)],
    })
    store.getState().importPlan({ plan, boundary: { x: 0, y: 0, width: 6, depth: 4 }, underlay })
    const { data } = store.getState()

    expect(data.walls).toHaveLength(4)
    expect(data.walls[0]).toMatchObject({ thickness: 0.2, height: 2.7, texture: null })
    expect(data.doors[0]).toMatchObject({ wallId: data.walls[0]?.id, hinge: 'end', side: 'right' })
    expect(data.windows[0]).toMatchObject({
      wallId: data.walls[2]?.id,
      width: 1.5,
      sillHeight: 0.9,
    })
    expect(data.furniture).toHaveLength(0)
    expect(data.rooms).toHaveLength(1)
    expect(data.underlay).toEqual(underlay)

    store.getState().undo()
    expect(store.getState().data.furniture).toHaveLength(1)
    expect(store.getState().data.underlay).toBeNull()
  })

  it('shows, fades and removes the tracing image', () => {
    const store = storeWith({ underlay })
    store.getState().updateUnderlay({ opacity: 0.25 })
    store.getState().updateUnderlay({ visible: false })
    expect(store.getState().data.underlay).toMatchObject({ opacity: 0.25, visible: false })
    store.getState().updateUnderlay({ opacity: 3 })
    expect(store.getState().data.underlay?.opacity).toBe(1)
    store.getState().setUnderlay(null)
    expect(store.getState().data.underlay).toBeNull()
    expect(store.getState().past).toHaveLength(4)
  })

  it('frames the plan, the home and a lone tracing image', () => {
    const store = storeWith({ underlay })
    store.getState().fitToContent(1000, 800)
    const { viewport } = store.getState()
    // The image's centre (5, 4) lands in the middle of the canvas.
    expect(5 * viewport.scale + viewport.x).toBeCloseTo(500)
    expect(4 * viewport.scale + viewport.y).toBeCloseTo(400)
  })
})

describe('floors', () => {
  function twoFloorStore() {
    const store = storeWith({ walls: rectangleWalls('r', 0, 0, 6, 4) })
    store.getState().addFloor()
    return store
  }

  it('starts on the ground floor and keeps the project in sync with edits', () => {
    const store = storeWith()
    expect(store.getState().document.floors.map((f) => f.name)).toEqual(['Ground floor'])
    drawRectangle(store, 0, 0, 4, 3)
    expect(store.getState().document.floors[0]?.walls).toBe(store.getState().data.walls)
  })

  it('adds an empty floor on top and switches to it, as one undo step', () => {
    const store = twoFloorStore()
    const { document, floorId, data } = store.getState()
    expect(document.floors.map((f) => f.name)).toEqual(['Ground floor', 'First floor'])
    expect(floorId).toBe(document.floors[1]?.id)
    expect(data.walls).toHaveLength(0)
    store.getState().undo()
    expect(store.getState().document.floors).toHaveLength(1)
    expect(store.getState().data.walls).toHaveLength(4)
  })

  it('switches floors without an undo step, clearing the selection', () => {
    const store = twoFloorStore()
    const ground = store.getState().document.floors[0]?.id ?? ''
    const pastBefore = store.getState().past.length
    store.getState().setActiveFloor(ground)
    store.getState().selectAll()
    expect(store.getState().data.walls).toHaveLength(4)
    store.getState().setActiveFloor(store.getState().document.floors[1]?.id ?? '')
    expect(store.getState().selection).toEqual([])
    expect(store.getState().past).toHaveLength(pastBefore)
  })

  it('edits only the active floor and undoes on the floor where the change was made', () => {
    const store = twoFloorStore()
    drawRectangle(store, 1, 1, 2, 2)
    const upper = store.getState().floorId
    const ground = store.getState().document.floors[0]?.id ?? ''
    expect(store.getState().document.floors[0]?.walls).toHaveLength(4)
    expect(store.getState().document.floors[1]?.walls).toHaveLength(4)

    store.getState().setActiveFloor(ground)
    store.getState().undo() // the last wall drawn upstairs
    expect(store.getState().floorId).toBe(upper)
    expect(store.getState().data.walls).toHaveLength(3)
    store.getState().redo()
    expect(store.getState().data.walls).toHaveLength(4)
  })

  it('copies a floor’s walls, openings and room names with new IDs', () => {
    const store = storeWith({
      walls: rectangleWalls('r', 0, 0, 6, 4),
      doors: [door('d1', 'r-top', 2)],
    })
    store.getState().renameRoom(store.getState().data.rooms[0]?.id ?? '', 'Hall')
    store.getState().duplicateFloor()
    const { data, document } = store.getState()
    expect(document.floors).toHaveLength(2)
    expect(data.walls).toHaveLength(4)
    expect(data.walls[0]?.id).not.toBe(document.floors[0]?.walls[0]?.id)
    expect(data.doors[0]?.wallId).toBe(data.walls[0]?.id)
    expect(data.rooms[0]?.label).toBe('Hall')
    expect(data.furniture).toEqual([])
  })

  it('renames floors and deletes them, but never the last one', () => {
    const store = twoFloorStore()
    const upper = store.getState().floorId
    store.getState().renameFloor(upper, '  Attic  ')
    expect(store.getState().document.floors[1]?.name).toBe('Attic')
    store.getState().renameFloor(upper, '   ')
    expect(store.getState().document.floors[1]?.name).toBe('Attic')

    store.getState().deleteFloor(upper)
    expect(store.getState().document.floors).toHaveLength(1)
    expect(store.getState().data.walls).toHaveLength(4)
    store.getState().deleteFloor(store.getState().floorId)
    expect(store.getState().document.floors).toHaveLength(1)
  })

  it('shares the home size: it has to fit every floor', () => {
    const store = twoFloorStore()
    // The ground floor is 6 × 4 m; the empty upper floor is active.
    expect(store.getState().setBoundary({ x: 0, y: 0, width: 5, depth: 5 })).toBe(false)
    expect(store.getState().setBoundary({ x: 0, y: 0, width: 8, depth: 5 })).toBe(true)
    expect(store.getState().document.boundary).toEqual({ x: 0, y: 0, width: 8, depth: 5 })
  })

  it('saves prices with the project as an undo step', () => {
    const store = storeWith()
    const costs = { currency: 'EUR', rates: { 'floor.oak': 90 }, contingency: 5 }
    store.getState().setCostSettings(costs)
    expect(store.getState().document.costs).toEqual(costs)
    store.getState().undo()
    expect(store.getState().document.costs).toBeNull()
  })
})
