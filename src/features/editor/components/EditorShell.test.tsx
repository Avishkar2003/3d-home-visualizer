import { act, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createMemoryRouter } from 'react-router'
import { RouterProvider } from 'react-router/dom'
import { toast } from 'sonner'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { Toaster } from '@/components/ui/sonner'
import { TooltipProvider } from '@/components/ui/tooltip'
import { EditorShell } from '@/features/editor/components/EditorShell'
import { createEditorStore, type EditorStoreApi } from '@/features/editor/store/editorStore'
import { EditorStoreProvider } from '@/features/editor/store/EditorStoreProvider'
import { createEmptyProjectData } from '@/lib/projects/factory'
import { saveProjectData } from '@/lib/projects/repository'
import { makeProject } from '@/test/fixtures'
import { door, furniture, rectangleWalls } from '@/test/plan'

// Konva needs a real <canvas>; canvas behaviour is covered by useCanvasInteraction tests.
vi.mock('@/features/editor/canvas2d/PlanCanvas', () => ({
  PlanCanvas: () => <div data-testid="plan-canvas" />,
}))
vi.mock('@/features/editor/view3d/View3D', () => ({
  default: () => <div data-testid="view-3d" />,
}))
vi.mock('@/lib/projects/repository', () => ({ saveProjectData: vi.fn(() => Promise.resolve()) }))

function renderShell() {
  const project = makeProject({
    id: 'p1',
    title: 'Lake house',
    data: {
      ...createEmptyProjectData('m'),
      walls: rectangleWalls('r', 0, 0, 4, 3),
      doors: [door('d1', 'r-top', 2)],
      furniture: [furniture('f1', 'armchair', 2, 1.5)],
    },
  })
  const store: EditorStoreApi = createEditorStore(project)
  const router = createMemoryRouter(
    [
      {
        path: '*',
        element: (
          <TooltipProvider>
            <EditorStoreProvider project={project} store={store}>
              <EditorShell />
            </EditorStoreProvider>
            <Toaster />
          </TooltipProvider>
        ),
      },
    ],
    { initialEntries: ['/editor/p1'] },
  )
  const view = render(<RouterProvider router={router} />)
  return { store, user: userEvent.setup(), ...view }
}

afterEach(() => {
  vi.useRealTimers()
  toast.dismiss()
})

describe('EditorShell', () => {
  it('shows the project, tools and a plan summary', () => {
    renderShell()
    expect(screen.getByRole('heading', { name: 'Lake house' })).toBeInTheDocument()
    expect(screen.getByRole('toolbar', { name: 'Drawing tools' })).toBeInTheDocument()
    expect(screen.getByText('Saved')).toBeInTheDocument()
    const properties = screen.getByRole('complementary', { name: 'Properties' })
    expect(within(properties).getByText('Walls')).toBeInTheDocument()
    expect(screen.getByText(/4 walls · 1 room/)).toBeInTheDocument()
  })

  it('switches tools from the toolbar and shows the matching hint', async () => {
    const { store, user } = renderShell()
    await user.click(screen.getByRole('button', { name: 'Draw wall' }))
    expect(store.getState().tool).toBe('wall')
    expect(screen.getByRole('button', { name: 'Draw wall' })).toHaveAttribute(
      'aria-pressed',
      'true',
    )
    expect(screen.getByText('Click to start a wall')).toBeInTheDocument()
  })

  it('edits wall thickness in the properties panel, with undo from the toolbar', async () => {
    const { store, user } = renderShell()
    act(() => {
      store.getState().setSelection(['r-top'])
    })
    const thickness = screen.getByLabelText('Thickness')
    expect(thickness).toHaveValue('0.20 m')

    await user.clear(thickness)
    await user.type(thickness, '25 cm{Enter}')
    expect(store.getState().data.walls.find((w) => w.id === 'r-top')?.thickness).toBeCloseTo(0.25)

    await user.click(screen.getByRole('button', { name: 'Undo' }))
    expect(store.getState().data.walls.find((w) => w.id === 'r-top')?.thickness).toBe(0.2)
  })

  it('rejects invalid lengths with a message', async () => {
    const { store, user } = renderShell()
    act(() => {
      store.getState().setSelection(['r-top'])
    })
    const length = screen.getByLabelText('Length')
    await user.clear(length)
    await user.type(length, 'banana{Enter}')
    expect(screen.getByText(/Enter a length such as/)).toBeInTheDocument()
    expect(length).toHaveValue('4.00 m')
  })

  it('changes the door type', async () => {
    const { store, user } = renderShell()
    act(() => {
      store.getState().setSelection(['d1'])
    })
    await user.click(screen.getByRole('radio', { name: 'Sliding' }))
    expect(store.getState().data.doors[0]?.type).toBe('sliding')
  })

  it('renames a room through the dialog', async () => {
    const { store, user } = renderShell()
    act(() => {
      store.getState().openRoomDialog(store.getState().data.rooms[0]?.id ?? '')
    })
    const dialog = await screen.findByRole('dialog', { name: 'Name this room' })
    await user.click(within(dialog).getByRole('button', { name: 'Kitchen' }))
    await user.click(within(dialog).getByRole('button', { name: 'Save' }))
    expect(store.getState().data.rooms[0]?.label).toBe('Kitchen')
  })

  it('switches units from the status bar', async () => {
    const { store, user } = renderShell()
    await user.click(screen.getByRole('radio', { name: 'ft' }))
    expect(store.getState().data.unit).toBe('ft')
    expect(screen.getByText(/4 walls · 1 room · \d+ ft²/)).toBeInTheDocument()
  })

  it('auto-saves changes after a short pause', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'] })
    const { store } = renderShell()
    act(() => {
      store.getState().updateWall('r-top', { height: 3 })
    })
    expect(screen.getByText('Unsaved changes')).toBeInTheDocument()

    await act(async () => {
      await vi.advanceTimersByTimeAsync(1100)
    })

    // No canvas in jsdom, so no thumbnail: the stored one is left alone.
    expect(saveProjectData).toHaveBeenCalledWith('p1', store.getState().data, {
      thumbnailUrl: undefined,
    })
    expect(screen.getByText('Saved')).toBeInTheDocument()
  })

  it('switches to the 3D view and back to 2D when a drawing tool is picked', async () => {
    const { store, user } = renderShell()
    await user.click(screen.getByRole('button', { name: '3D' }))
    expect(await screen.findByTestId('view-3d')).toBeInTheDocument()
    expect(store.getState().viewMode).toBe('3d')

    await user.click(screen.getByRole('button', { name: 'Draw wall' }))
    expect(store.getState()).toMatchObject({ viewMode: '2d', tool: 'wall' })
    expect(await screen.findByTestId('plan-canvas')).toBeInTheDocument()
  })

  it('edits furniture size, rotation and colour', async () => {
    const { store, user } = renderShell()
    act(() => {
      store.getState().setSelection(['f1'])
    })
    const properties = screen.getByRole('complementary', { name: 'Armchair' })
    const width = within(properties).getByLabelText('Width')
    await user.clear(width)
    await user.type(width, '1.2{Enter}')
    expect(store.getState().data.furniture[0]?.scale.x).toBeCloseTo(1.2 / 0.9)

    await user.click(within(properties).getByRole('button', { name: 'Rotate right' }))
    expect(store.getState().data.furniture[0]?.rotation).toBe(90)

    await user.click(within(properties).getByRole('radio', { name: 'Mustard' }))
    expect(store.getState().data.furniture[0]?.color).toBe('#c9a227')
    await user.click(within(properties).getByRole('button', { name: 'Reset' }))
    expect(store.getState().data.furniture[0]?.color).toBeNull()

    await user.click(within(properties).getByRole('radio', { name: 'Leather' }))
    expect(store.getState().data.furniture[0]?.texture).toBe('leather')
  })

  it('flips which way a door opens', async () => {
    const { store, user } = renderShell()
    act(() => {
      store.getState().setSelection(['d1'])
    })
    await user.click(screen.getByRole('button', { name: 'Open other way' }))
    await user.click(screen.getByRole('button', { name: 'Flip hinge' }))
    expect(store.getState().data.doors[0]).toMatchObject({ side: 'right', hinge: 'end' })
  })

  it('applies wall materials and locks the paint colour for self-coloured ones', async () => {
    const { store, user } = renderShell()
    act(() => {
      store.getState().setSelection(['r-top'])
    })
    await user.click(screen.getByRole('radio', { name: 'Brick' }))
    expect(store.getState().data.walls.find((w) => w.id === 'r-top')?.texture).toBe('brick')
    expect(screen.getByText('Brick has its own colour.')).toBeInTheDocument()
    expect(screen.getByRole('radio', { name: 'Sky' })).toBeDisabled()
  })

  it('opens the plan export dialog and reports export errors', async () => {
    const { user } = renderShell()
    await user.click(screen.getByRole('button', { name: /export/i }))
    await user.click(await screen.findByRole('menuitem', { name: /plan as png or pdf/i }))
    const dialog = await screen.findByRole('dialog', { name: 'Export plan' })
    await user.click(within(dialog).getByRole('radio', { name: 'PNG image' }))
    expect(within(dialog).getByRole('radio', { name: /High/ })).toBeInTheDocument()
    // jsdom has no 2D canvas, so the export fails with an explanation.
    await user.click(within(dialog).getByRole('button', { name: 'Download PNG' }))
    expect(await screen.findByText('Couldn’t export the plan')).toBeInTheDocument()
  })

  it('asks for the 3D view when taking a snapshot', async () => {
    const { store, user } = renderShell()
    await user.click(screen.getByRole('button', { name: /export/i }))
    await user.click(await screen.findByRole('menuitem', { name: /3d snapshot/i }))
    expect(store.getState().viewMode).toBe('3d')
    const dialog = await screen.findByRole('dialog', { name: '3D snapshot' })
    expect(within(dialog).getByRole('button', { name: 'Preparing 3D view…' })).toBeDisabled()
  })
})
