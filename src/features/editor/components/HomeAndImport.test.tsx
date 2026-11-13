import { render, screen, within } from '@testing-library/react'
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
import type * as ImageFile from '@/features/editor/import/imageFile'
import { createEmptyProjectData } from '@/lib/projects/factory'
import { makeProject } from '@/test/fixtures'
import { rectangleWalls } from '@/test/plan'
import { samplePlanImage } from '@/test/planImage'
import type { ProjectData } from '@/types/project'

vi.mock('@/features/editor/canvas2d/PlanCanvas', () => ({
  PlanCanvas: () => <div data-testid="plan-canvas" />,
}))
vi.mock('@/lib/projects/repository', () => ({ saveProjectData: vi.fn(() => Promise.resolve()) }))
// jsdom can't decode images: hand the real detector a synthetic 15 × 10 m plan.
vi.mock('@/features/editor/import/imageFile', async (importOriginal) => ({
  ...(await importOriginal<typeof ImageFile>()),
  decodeImage: vi.fn(() => Promise.resolve({ naturalWidth: 400, naturalHeight: 300 })),
  analysisPixels: vi.fn(() => samplePlanImage()),
  underlayDataUrl: vi.fn(() => 'data:image/webp;base64,AAAA'),
}))

function renderShell(data: Partial<ProjectData> = {}, promptSetup = false) {
  const project = makeProject({ id: 'p1', data: { ...createEmptyProjectData('m'), ...data } })
  const store: EditorStoreApi = createEditorStore(project, { promptSetup })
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
  render(<RouterProvider router={router} />)
  return { store, user: userEvent.setup() }
}

const planImage = () => new File(['png'], 'house.png', { type: 'image/png' })

/** Opens the import dialog, uploads the sample plan and waits for the review step. */
async function uploadPlan(user: ReturnType<typeof userEvent.setup>) {
  await user.click(screen.getByRole('button', { name: 'Import' }))
  await user.upload(screen.getByLabelText(/drop an image here/i), planImage())
  await screen.findByText('house.png')
  return screen.getByRole('dialog', { name: 'Import a floor plan' })
}

afterEach(() => {
  toast.dismiss()
})

describe('home size', () => {
  it('sets the size from the properties panel', async () => {
    const { store, user } = renderShell()
    const panel = screen.getByRole('complementary', { name: 'Properties' })
    expect(within(panel).getByText(/not set/i)).toBeInTheDocument()

    await user.click(within(panel).getByRole('button', { name: 'Set size…' }))
    const dialog = screen.getByRole('dialog', { name: 'Set up your home' })
    await user.type(within(dialog).getByLabelText('Width'), '12')
    await user.type(within(dialog).getByLabelText('Depth'), '9.5 m')
    await user.click(within(dialog).getByRole('button', { name: 'Start drawing' }))

    expect(store.getState().data.boundary).toEqual({ x: 0, y: 0, width: 12, depth: 9.5 })
    expect(within(panel).getByText('12.00 m × 9.50 m')).toBeInTheDocument()
  })

  it('refuses a size smaller than the plan, and removes the limit', async () => {
    const { store, user } = renderShell({ walls: rectangleWalls('r', 0, 0, 8, 6) })
    await user.click(screen.getByRole('button', { name: 'Set size…' }))
    const dialog = screen.getByRole('dialog', { name: 'Home size' })
    await user.type(within(dialog).getByLabelText('Width'), '5')
    await user.type(within(dialog).getByLabelText('Depth'), '5')
    await user.click(within(dialog).getByRole('button', { name: 'Save' }))
    expect(within(dialog).getByText(/what you’ve drawn is 8\.00 m × 6\.00 m/i)).toBeInTheDocument()

    await user.clear(within(dialog).getByLabelText('Width'))
    await user.type(within(dialog).getByLabelText('Width'), '10')
    await user.clear(within(dialog).getByLabelText('Depth'))
    await user.type(within(dialog).getByLabelText('Depth'), 'abc')
    await user.click(within(dialog).getByRole('button', { name: 'Save' }))
    expect(within(dialog).getByText(/enter sizes such as/i)).toBeInTheDocument()

    await user.clear(within(dialog).getByLabelText('Depth'))
    await user.type(within(dialog).getByLabelText('Depth'), '8')
    await user.click(within(dialog).getByRole('button', { name: 'Save' }))
    expect(store.getState().data.boundary).toEqual({ x: 0, y: 0, width: 10, depth: 8 })

    await user.click(screen.getByRole('button', { name: 'Change size…' }))
    await user.click(screen.getByRole('button', { name: 'Remove size limit' }))
    expect(store.getState().data.boundary).toBeNull()
  })

  it('explains edits that would leave the home', async () => {
    const { store } = renderShell({
      walls: rectangleWalls('r', 0, 0, 4, 3),
      boundary: { x: 0, y: 0, width: 4, depth: 3 },
    })
    store.getState().selectAll()
    store.getState().duplicateSelection()
    expect(await screen.findByText('That would go outside the home')).toBeInTheDocument()
  })

  it('offers to import a floor plan when an empty project opens', async () => {
    const { user } = renderShell({}, true)
    const setup = screen.getByRole('dialog', { name: 'Set up your home' })
    await user.click(within(setup).getByRole('button', { name: /import a floor plan image/i }))
    expect(screen.getByRole('dialog', { name: 'Import a floor plan' })).toBeInTheDocument()
  })
})

describe('importing a floor plan image', () => {
  it('reads walls, doors and windows and creates the plan at the real size', async () => {
    const { store, user } = renderShell()
    const dialog = await uploadPlan(user)
    expect(within(dialog).getByText(/enter the size to see/i)).toBeInTheDocument()
    await user.type(within(dialog).getByLabelText('Width'), '15')
    // Left empty, the depth follows the drawing's proportions.
    expect(within(dialog).getByLabelText('Depth')).toHaveAttribute('placeholder', '≈ 10.00 m')
    expect(
      within(dialog).getByText('Will create 5 walls, 2 doors and 1 window.'),
    ).toBeInTheDocument()

    await user.click(within(dialog).getByRole('button', { name: 'Create plan' }))
    const { data } = store.getState()
    expect(data.walls).toHaveLength(5)
    expect(data.doors).toHaveLength(2)
    expect(data.windows).toHaveLength(1)
    expect(data.rooms).toHaveLength(2)
    expect(data.boundary).toEqual({ x: 0, y: 0, width: 15, depth: 10 })
    expect(data.underlay).toMatchObject({ src: 'data:image/webp;base64,AAAA', visible: true })
    expect(await screen.findByText('Created 5 walls, 2 doors and 1 window')).toBeInTheDocument()
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('adds the image for tracing without touching the plan', async () => {
    const { store, user } = renderShell({ walls: rectangleWalls('r', 0, 0, 4, 3) })
    const dialog = await uploadPlan(user)
    expect(within(dialog).getByText(/replaces what’s on the plan/i)).toBeInTheDocument()

    await user.click(within(dialog).getByRole('radio', { name: 'Trace it myself' }))
    await user.type(within(dialog).getByLabelText('Width'), '15')
    await user.click(within(dialog).getByRole('button', { name: 'Add image' }))

    const { data } = store.getState()
    expect(data.walls).toHaveLength(4)
    expect(data.underlay?.width).toBeCloseTo(20)
    expect(data.underlay?.x).toBeCloseTo(-2)

    // The panel controls the image afterwards.
    const panel = screen.getByRole('complementary', { name: 'Properties' })
    await user.click(within(panel).getByRole('radio', { name: '25%' }))
    expect(store.getState().data.underlay?.opacity).toBe(0.25)
    await user.click(within(panel).getByLabelText('Show under the plan'))
    expect(store.getState().data.underlay?.visible).toBe(false)
    await user.click(within(panel).getByRole('button', { name: 'Remove image' }))
    expect(store.getState().data.underlay).toBeNull()
  })

  it('needs a size before creating the plan', async () => {
    const { store, user } = renderShell()
    const dialog = await uploadPlan(user)
    await user.click(within(dialog).getByRole('button', { name: 'Create plan' }))
    expect(within(dialog).getByText(/enter sizes such as/i)).toBeInTheDocument()
    expect(store.getState().data.walls).toHaveLength(0)
  })

  it('explains files it cannot read', async () => {
    renderShell()
    const user = userEvent.setup({ applyAccept: false })
    await user.click(screen.getByRole('button', { name: 'Import' }))
    const pdf = new File(['%PDF'], 'plan.pdf', { type: 'application/pdf' })
    await user.upload(screen.getByLabelText(/drop an image here/i), pdf)
    expect(screen.getByText(/pdfs can’t be read yet/i)).toBeInTheDocument()

    const notes = new File(['hello'], 'notes.txt', { type: 'text/plain' })
    await user.upload(screen.getByLabelText(/drop an image here/i), notes)
    expect(screen.getByText(/that file isn’t an image/i)).toBeInTheDocument()
  })
})
