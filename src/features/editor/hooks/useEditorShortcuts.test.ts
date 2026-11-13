import { describe, expect, it } from 'vitest'
import { createEditorStore } from '@/features/editor/store/editorStore'
import { handleEditorShortcut } from '@/features/editor/hooks/useEditorShortcuts'
import { singleFloorData } from '@/lib/projects/factory'
import { makeProject } from '@/test/fixtures'
import { door, furniture, rectangleWalls } from '@/test/plan'

function setup() {
  const store = createEditorStore(
    makeProject({
      data: singleFloorData({
        walls: rectangleWalls('r', 0, 0, 4, 3),
        doors: [door('d', 'r-top', 2)],
        furniture: [furniture('chair', 'armchair', 2, 1.5)],
      }),
    }),
  )
  const press = (key: string, init: KeyboardEventInit = {}) => {
    const event = new KeyboardEvent('keydown', { key, cancelable: true, ...init })
    handleEditorShortcut(store, event)
    return event
  }
  return { store, press }
}

describe('editor shortcuts', () => {
  it('switches tools with single keys', () => {
    const { store, press } = setup()
    press('w')
    expect(store.getState().tool).toBe('wall')
    press('M')
    expect(store.getState().tool).toBe('measure')
    press('v')
    expect(store.getState().tool).toBe('select')
  })

  it('undoes and redoes', () => {
    const { store, press } = setup()
    store.getState().updateWall('r-top', { thickness: 0.3 })
    expect(press('z', { ctrlKey: true }).defaultPrevented).toBe(true)
    expect(store.getState().data.walls[0]?.thickness).toBe(0.2)
    press('y', { ctrlKey: true })
    expect(store.getState().data.walls[0]?.thickness).toBe(0.3)
    press('z', { metaKey: true })
    press('z', { metaKey: true, shiftKey: true })
    expect(store.getState().data.walls[0]?.thickness).toBe(0.3)
  })

  it('deletes, duplicates and selects all', () => {
    const { store, press } = setup()
    press('a', { ctrlKey: true })
    // 4 walls, the door and the chair.
    expect(store.getState().selection).toHaveLength(6)
    store.getState().setSelection(['r-top'])
    expect(press('d', { ctrlKey: true }).defaultPrevented).toBe(true)
    expect(store.getState().data.walls).toHaveLength(5)
    press('Delete')
    expect(store.getState().data.walls).toHaveLength(4)
  })

  it('Escape finishes drawing, then clears selection, then returns to Select', () => {
    const { store, press } = setup()
    store.getState().setTool('wall')
    store.getState().startWall({ x: 0, y: 0 })
    press('Escape')
    expect(store.getState().draft).toBeNull()
    expect(store.getState().tool).toBe('wall')
    press('Escape')
    expect(store.getState().tool).toBe('select')

    store.getState().setSelection(['r-top'])
    press('Escape')
    expect(store.getState().selection).toEqual([])
  })

  it('nudges the selection with arrow keys (Shift = 10 grid steps)', () => {
    const { store, press } = setup()
    store.getState().setSelection(['r-top'])
    press('ArrowUp')
    expect(store.getState().data.walls[0]?.y1).toBeCloseTo(-0.1)
    press('ArrowUp', { shiftKey: true })
    expect(store.getState().data.walls[0]?.y1).toBeCloseTo(-1.1)
  })

  it('ignores keys typed into inputs', () => {
    const { store } = setup()
    const input = document.createElement('input')
    document.body.append(input)
    input.addEventListener('keydown', (event) => {
      handleEditorShortcut(store, event)
    })
    input.dispatchEvent(new KeyboardEvent('keydown', { key: 'w', bubbles: true }))
    expect(store.getState().tool).toBe('select')
    input.remove()
  })

  it('rotates the selection with Q and E (Shift for 15°)', () => {
    const { store, press } = setup()
    store.getState().setSelection(['chair'])
    expect(press('e').defaultPrevented).toBe(true)
    expect(store.getState().data.furniture[0]?.rotation).toBe(90)
    press('Q', { shiftKey: true })
    expect(store.getState().data.furniture[0]?.rotation).toBe(75)
  })

  it('flips the selected door with F and Shift+F', () => {
    const { store, press } = setup()
    store.getState().setSelection(['d'])
    press('f')
    expect(store.getState().data.doors[0]).toMatchObject({ hinge: 'start', side: 'right' })
    press('F', { shiftKey: true })
    expect(store.getState().data.doors[0]).toMatchObject({ hinge: 'end', side: 'right' })
  })

  it('goes up and down floors with Page Up and Page Down', () => {
    const { store, press } = setup()
    const ground = store.getState().floorId
    const upper = store.getState().addFloor() ?? ''
    expect(press('PageDown').defaultPrevented).toBe(true)
    expect(store.getState().floorId).toBe(ground)
    press('PageDown') // already at the bottom
    expect(store.getState().floorId).toBe(ground)
    press('PageUp')
    expect(store.getState().floorId).toBe(upper)
  })

  it('ignores drawing tools and 2D zoom in the 3D view', () => {
    const { store, press } = setup()
    store.getState().setViewMode('3d')
    const scale = store.getState().viewport.scale
    press('w')
    press('+')
    expect(store.getState().tool).toBe('select')
    expect(store.getState().viewport.scale).toBe(scale)
    // Object commands still work.
    store.getState().setSelection(['chair'])
    press('Delete')
    expect(store.getState().data.furniture).toHaveLength(0)
  })

  it('leaves the keyboard to the camera in walkthrough mode', () => {
    const { store, press } = setup()
    store.getState().setViewMode('walk')
    store.getState().setSelection(['chair'])
    press('d')
    press('Delete')
    expect(store.getState().tool).toBe('select')
    expect(store.getState().data.furniture).toHaveLength(1)
  })
})
