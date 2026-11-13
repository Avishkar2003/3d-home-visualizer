import { useRef } from 'react'
import { act, createEvent, fireEvent, render, screen } from '@testing-library/react'
import { beforeEach, describe, expect, it } from 'vitest'
import { useCanvasInteraction } from '@/features/editor/canvas2d/useCanvasInteraction'
import { useEditorStoreApi } from '@/features/editor/store/context'
import { createEditorStore, type EditorStoreApi } from '@/features/editor/store/editorStore'
import { EditorStoreProvider } from '@/features/editor/store/EditorStoreProvider'
import { singleFloorData } from '@/lib/projects/factory'
import { makeProject } from '@/test/fixtures'
import { FURNITURE_DRAG_TYPE, setDraggedCatalogItem } from '@/features/editor/catalog/catalogDrag'
import { furniture, rectangleWalls } from '@/test/plan'
import type { PlanData } from '@/types/project'

/** 100 px per meter, origin at the top-left: screen (400, 300) = world (4 m, 3 m). */
const SCALE = 100

function Surface() {
  const api = useEditorStoreApi()
  const ref = useRef<HTMLDivElement>(null)
  const { handlers, cursor, overlay } = useCanvasInteraction(api, ref)
  return (
    <div
      ref={ref}
      data-testid="surface"
      data-cursor={cursor}
      data-hover={overlay.hover?.kind ?? ''}
      data-preview={overlay.openingPreview ? 'yes' : ''}
      data-marquee={overlay.marquee ? 'yes' : ''}
      data-furniture-preview={overlay.furniturePreview?.itemId ?? ''}
      tabIndex={0}
      {...handlers}
    />
  )
}

let store: EditorStoreApi

function setup(data: Partial<PlanData> = {}) {
  const project = makeProject({ data: singleFloorData(data) })
  store = createEditorStore(project)
  store.getState().setViewport({ x: 0, y: 0, scale: SCALE })
  render(
    <EditorStoreProvider project={project} store={store}>
      <Surface />
    </EditorStoreProvider>,
  )
  return screen.getByTestId('surface')
}

interface PointerInit {
  shiftKey?: boolean
  button?: number
}

function down(el: HTMLElement, x: number, y: number, init: PointerInit = {}) {
  fireEvent.pointerDown(el, { clientX: x, clientY: y, pointerId: 1, button: 0, ...init })
}
function move(el: HTMLElement, x: number, y: number, init: PointerInit = {}) {
  fireEvent.pointerMove(el, { clientX: x, clientY: y, pointerId: 1, ...init })
}
function up(el: HTMLElement, x: number, y: number) {
  fireEvent.pointerUp(el, { clientX: x, clientY: y, pointerId: 1, button: 0 })
}
function click(el: HTMLElement, x: number, y: number, init: PointerInit = {}) {
  down(el, x, y, init)
  up(el, x, y)
}

beforeEach(() => {
  // Each test renders a fresh store.
})

describe('wall tool', () => {
  it('draws a closed room with clicks and snaps to the grid', () => {
    const el = setup()
    act(() => {
      store.getState().setTool('wall')
    })
    click(el, 1, 2) // snaps to (0, 0)
    click(el, 402, 0)
    click(el, 400, 299)
    click(el, 0, 300)
    click(el, 3, 2) // snaps onto the start point → closes the loop

    const { walls, rooms } = store.getState().data
    expect(walls).toHaveLength(4)
    expect(walls[0]).toMatchObject({ x1: 0, y1: 0, x2: 4, y2: 0 })
    expect(rooms).toHaveLength(1)
    expect(store.getState().draft).toBeNull()
  })

  it('finishes the chain on double-click', () => {
    const el = setup()
    act(() => {
      store.getState().setTool('wall')
    })
    click(el, 0, 0)
    click(el, 300, 0)
    fireEvent.doubleClick(el, { clientX: 300, clientY: 0 })
    expect(store.getState().draft).toBeNull()
    expect(store.getState().data.walls).toHaveLength(1)
  })

  it('constrains to 15° steps with Shift', () => {
    const el = setup()
    act(() => {
      store.getState().setTool('wall')
    })
    click(el, 0, 0)
    click(el, 400, 30, { shiftKey: true })
    expect(store.getState().data.walls[0]?.y2).toBeCloseTo(0)
  })
})

describe('home boundary', () => {
  const HOME = { x: 0, y: 0, width: 5, depth: 4 }

  it('keeps wall points inside the home', () => {
    const el = setup({ boundary: HOME })
    act(() => {
      store.getState().setTool('wall')
    })
    click(el, 100, 100)
    click(el, 900, 100) // 9 m: clamped to the right edge at 5 m
    expect(store.getState().data.walls[0]).toMatchObject({ x1: 1, y1: 1, x2: 5, y2: 1 })
  })

  it("snaps to the home's edges and corners", () => {
    const el = setup({ boundary: HOME })
    act(() => {
      store.getState().setSettings({ snapToGrid: false })
      store.getState().setTool('wall')
    })
    click(el, 4, 396) // near the bottom-left corner (0, 4)
    click(el, 497, 250) // near the right edge (x = 5)
    expect(store.getState().data.walls[0]).toMatchObject({ x1: 0, y1: 4, x2: 5, y2: 2.5 })
  })

  it('lets the measure tool reach outside the home', () => {
    const el = setup({ boundary: HOME })
    act(() => {
      store.getState().setTool('measure')
    })
    click(el, 100, 100)
    click(el, 800, 100)
    expect(store.getState().measurement?.b).toMatchObject({ x: 8, y: 1 })
  })
})

describe('floors', () => {
  it('snaps to the walls of the floor below while drawing upstairs', () => {
    const el = setup({ walls: rectangleWalls('r', 1, 1, 3, 2) })
    act(() => {
      store.getState().addFloor()
      store.getState().setSettings({ snapToGrid: false })
      store.getState().setTool('wall')
    })
    click(el, 103, 98) // near the corner (1, 1) of the floor below
    click(el, 397, 303) // near its corner (4, 3)
    expect(store.getState().data.walls[0]).toMatchObject({ x1: 1, y1: 1, x2: 4, y2: 3 })
  })
})

describe('door and window tools', () => {
  it('previews and places a door on the nearest wall', () => {
    const el = setup({ walls: rectangleWalls('r', 0, 0, 4, 3) })
    act(() => {
      store.getState().setTool('door')
    })
    move(el, 200, 8)
    expect(el.dataset.preview).toBe('yes')
    expect(el.dataset.cursor).toBe('copy')

    click(el, 200, 8)
    expect(store.getState().data.doors).toEqual([
      expect.objectContaining({ wallId: 'r-top', offset: 2, width: 0.9 }),
    ])
  })

  it('does nothing away from walls', () => {
    const el = setup({ walls: rectangleWalls('r', 0, 0, 4, 3) })
    act(() => {
      store.getState().setTool('window')
    })
    move(el, 200, 150)
    expect(el.dataset.cursor).toBe('not-allowed')
    click(el, 200, 150)
    expect(store.getState().data.windows).toEqual([])
  })
})

describe('select tool', () => {
  it('selects a wall on click and shows a move cursor on hover', () => {
    const el = setup({ walls: rectangleWalls('r', 0, 0, 4, 3) })
    move(el, 200, 2)
    expect(el.dataset.cursor).toBe('move')
    click(el, 200, 2)
    expect(store.getState().selection).toEqual(['r-top'])
    expect(store.getState().past).toHaveLength(0) // a click is not an edit
  })

  it('drags a wall as one undoable step, stretching connected walls', () => {
    const el = setup({ walls: rectangleWalls('r', 0, 0, 4, 3) })
    down(el, 200, 2)
    move(el, 200, -50)
    move(el, 200, -98)
    up(el, 200, -98)

    const walls = store.getState().data.walls
    expect(walls.find((w) => w.id === 'r-top')).toMatchObject({ y1: -1, y2: -1 })
    expect(walls.find((w) => w.id === 'r-right')).toMatchObject({ y1: -1, y2: 3 })
    expect(store.getState().past).toHaveLength(1)
  })

  it('drags an endpoint handle of the selected wall', () => {
    const el = setup({ walls: rectangleWalls('r', 0, 0, 4, 3) })
    act(() => {
      store.getState().setSelection(['r-right'])
    })
    down(el, 400, 300) // end handle of r-right
    move(el, 502, 301)
    up(el, 502, 301)
    expect(store.getState().data.walls.find((w) => w.id === 'r-right')).toMatchObject({
      x2: 5,
      y2: 3,
    })
    // The joined bottom wall follows.
    expect(store.getState().data.walls.find((w) => w.id === 'r-bottom')).toMatchObject({
      x1: 5,
      y1: 3,
    })
  })

  it('box-selects walls touched by the marquee', () => {
    const el = setup({ walls: rectangleWalls('r', 0, 0, 4, 3) })
    down(el, -50, -50)
    move(el, 150, 50)
    expect(el.dataset.marquee).toBe('yes')
    up(el, 150, 50)
    expect([...store.getState().selection].sort()).toEqual(['r-left', 'r-top'])
    expect(el.dataset.marquee).toBe('')
  })

  it('clears the selection when clicking empty space, keeps it with Shift', () => {
    const el = setup({ walls: rectangleWalls('r', 0, 0, 4, 3) })
    act(() => {
      store.getState().setSelection(['r-top'])
    })
    click(el, 800, 800, { shiftKey: true })
    expect(store.getState().selection).toEqual(['r-top'])
    click(el, 800, 800)
    expect(store.getState().selection).toEqual([])
  })

  it('opens the room dialog on double-click inside a room', () => {
    const el = setup({ walls: rectangleWalls('r', 0, 0, 4, 3) })
    fireEvent.doubleClick(el, { clientX: 200, clientY: 150 })
    expect(store.getState().renamingRoomId).toBe(store.getState().data.rooms[0]?.id)
  })
})

describe('room and measure tools', () => {
  it('room tool opens the naming dialog for the clicked room', () => {
    const el = setup({ walls: rectangleWalls('r', 0, 0, 4, 3) })
    act(() => {
      store.getState().setTool('room')
    })
    click(el, 200, 150)
    expect(store.getState().renamingRoomId).toBe(store.getState().data.rooms[0]?.id)
  })

  it('measure tool records two snapped points', () => {
    const el = setup()
    act(() => {
      store.getState().setTool('measure')
    })
    click(el, 1, 1)
    click(el, 299, 401)
    expect(store.getState().measurement).toEqual({ a: { x: 0, y: 0 }, b: { x: 3, y: 4 } })
  })
})

describe('navigation', () => {
  it('pans with the middle mouse button', () => {
    const el = setup()
    down(el, 100, 100, { button: 1 })
    move(el, 160, 130)
    up(el, 160, 130)
    expect(store.getState().viewport).toMatchObject({ x: 60, y: 30, scale: SCALE })
  })

  it('pans with Space + drag', () => {
    const el = setup()
    fireEvent.keyDown(document.body, { code: 'Space', key: ' ' })
    expect(el.dataset.cursor).toBe('grab')
    down(el, 0, 0)
    move(el, 40, -20)
    up(el, 40, -20)
    fireEvent.keyUp(document.body, { code: 'Space', key: ' ' })
    expect(store.getState().viewport).toMatchObject({ x: 40, y: -20 })
    expect(store.getState().data.walls).toHaveLength(0)
  })

  it('zooms around the pointer with the wheel', () => {
    const el = setup()
    fireEvent.wheel(el, { deltaY: -200, clientX: 100, clientY: 100 })
    const { scale, x } = store.getState().viewport
    expect(scale).toBeGreaterThan(SCALE)
    // The world point under the pointer (1 m, 1 m) stays under it.
    expect((100 - x) / scale).toBeCloseTo(1)
  })
})

/** jsdom has no DragEvent, so pointer coordinates are attached by hand. */
function drag(
  type: 'dragOver' | 'drop',
  el: HTMLElement,
  x: number,
  y: number,
  dataTransfer: Partial<DataTransfer>,
) {
  const event = createEvent[type](el, { dataTransfer })
  Object.defineProperties(event, { clientX: { value: x }, clientY: { value: y } })
  fireEvent(el, event)
}

describe('furniture', () => {
  // Room 0..6 × 0..4 m with 0.2 m walls (inner faces at 0.1 / 5.9 / 3.9).
  const room = () => rectangleWalls('r', 0, 0, 6, 4, 0.2)

  it('selects and drags an item, snapping it flush against a wall', () => {
    // Nightstand 0.5 × 0.4 m at (3, 2).
    const el = setup({ walls: room(), furniture: [furniture('n', 'nightstand', 3, 2)] })
    down(el, 300, 200)
    expect(store.getState().selection).toEqual(['n'])
    // Drag up to y ≈ 0.4: the back edge (y − 0.2) is within reach of the top wall's face.
    move(el, 300, 42)
    up(el, 300, 42)
    const item = store.getState().data.furniture[0]
    expect(item?.x).toBeCloseTo(3)
    expect(item?.y).toBeCloseTo(0.3) // 0.1 face + 0.2 half depth
    expect(store.getState().past).toHaveLength(1)
  })

  it('moves freely with Alt held', () => {
    const el = setup({ walls: room(), furniture: [furniture('n', 'nightstand', 3, 2)] })
    down(el, 300, 200)
    fireEvent.pointerMove(el, { clientX: 300, clientY: 42, pointerId: 1, altKey: true })
    up(el, 300, 42)
    expect(store.getState().data.furniture[0]?.y).toBeCloseTo(0.4)
  })

  it('resizes from a corner handle and rotates with the rotate handle', () => {
    const el = setup({ furniture: [furniture('n', 'nightstand', 3, 2)] })
    act(() => {
      store.getState().setSelection(['n'])
    })
    // Front-right corner at (3.25, 2.2) → drag to (3.55, 2.4).
    move(el, 325, 220)
    expect(el.dataset.hover).toBe('resize')
    down(el, 325, 220)
    move(el, 355, 240)
    up(el, 355, 240)
    const resized = store.getState().data.furniture[0]
    expect(resized?.scale.x).toBeCloseTo(0.8 / 0.5)
    expect(resized?.scale.y).toBeCloseTo(0.6 / 0.4)

    // The rotate handle sits 26 px behind the back edge: back edge y = 2.2 − 0.6 = 1.6 m.
    const item = store.getState().data.furniture[0]
    const handleY = ((item?.y ?? 0) - 0.3) * 100 - 26
    down(el, (item?.x ?? 0) * 100, handleY)
    move(el, (item?.x ?? 0) * 100 + 200, (item?.y ?? 0) * 100, { shiftKey: true })
    up(el, (item?.x ?? 0) * 100 + 200, (item?.y ?? 0) * 100)
    expect(store.getState().data.furniture[0]?.rotation).toBe(90)
  })

  it('previews and drops library items on the plan', () => {
    const el = setup({ walls: room() })
    const dataTransfer: Partial<DataTransfer> = {
      types: [FURNITURE_DRAG_TYPE],
      dropEffect: 'none',
      getData: (type: string) => (type === FURNITURE_DRAG_TYPE ? 'armchair' : ''),
    }
    setDraggedCatalogItem('armchair')
    drag('dragOver', el, 300, 200, dataTransfer)
    expect(el.dataset.furniturePreview).toBe('armchair')
    drag('drop', el, 300, 200, dataTransfer)
    setDraggedCatalogItem(null)

    const [item] = store.getState().data.furniture
    expect(item?.itemId).toBe('armchair')
    expect(item?.x).toBeCloseTo(3)
    expect(item?.y).toBeCloseTo(2)
    expect(store.getState().selection).toEqual([item?.id])
    expect(el.dataset.furniturePreview).toBe('')
  })

  it('ignores drags that are not library items', () => {
    const el = setup()
    drag('drop', el, 100, 100, { types: ['Files'], getData: () => '' })
    expect(store.getState().data.furniture).toHaveLength(0)
  })
})
