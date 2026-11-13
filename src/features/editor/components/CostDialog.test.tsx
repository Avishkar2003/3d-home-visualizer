import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createMemoryRouter } from 'react-router'
import { RouterProvider } from 'react-router/dom'
import { describe, expect, it, vi } from 'vitest'
import { TooltipProvider } from '@/components/ui/tooltip'
import { EditorShell } from '@/features/editor/components/EditorShell'
import { createEditorStore } from '@/features/editor/store/editorStore'
import { EditorStoreProvider } from '@/features/editor/store/EditorStoreProvider'
import { downloadBlob } from '@/lib/download'
import { singleFloorData } from '@/lib/projects/factory'
import { makeProject } from '@/test/fixtures'
import { door, furniture, rectangleWalls } from '@/test/plan'

vi.mock('@/features/editor/canvas2d/PlanCanvas', () => ({
  PlanCanvas: () => <div data-testid="plan-canvas" />,
}))
vi.mock('@/lib/projects/repository', () => ({ saveProjectData: vi.fn(() => Promise.resolve()) }))
vi.mock('@/lib/download', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  downloadBlob: vi.fn(),
}))

function renderShell() {
  const project = makeProject({
    id: 'p1',
    title: 'Lake house',
    data: singleFloorData({
      walls: rectangleWalls('r', 0, 0, 4, 3),
      doors: [door('d1', 'r-top', 2)],
      furniture: [furniture('f1', 'armchair', 2, 1.5), furniture('f2', 'armchair', 1, 1)],
    }),
  })
  const store = createEditorStore(project)
  const router = createMemoryRouter(
    [
      {
        path: '*',
        element: (
          <TooltipProvider>
            <EditorStoreProvider project={project} store={store}>
              <EditorShell />
            </EditorStoreProvider>
          </TooltipProvider>
        ),
      },
    ],
    { initialEntries: ['/editor/p1'] },
  )
  render(<RouterProvider router={router} />)
  return { store, user: userEvent.setup() }
}

describe('cost estimate', () => {
  it('shows the total in the panel and the breakdown in the dialog', async () => {
    const { user } = renderShell()
    const panel = screen.getByRole('complementary', { name: 'Properties' })
    expect(within(panel).getByText(/^\$\d{1,3}(,\d{3})*$/)).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Cost estimate' }))
    const dialog = screen.getByRole('dialog', { name: 'Cost estimate' })
    for (const group of ['Walls', 'Finishes', 'Doors and windows', 'Furniture']) {
      expect(within(dialog).getByRole('rowheader', { name: group })).toBeInTheDocument()
    }
    const chairs = within(dialog).getByRole('row', { name: /Armchair/ })
    expect(chairs).toHaveTextContent('2')
    expect(chairs).toHaveTextContent('$900')
  })

  it('saves edited prices, currency and contingency with the project', async () => {
    const { store, user } = renderShell()
    await user.click(screen.getByRole('button', { name: 'Cost estimate' }))
    const dialog = screen.getByRole('dialog', { name: 'Cost estimate' })

    const price = within(dialog).getByLabelText('Price per item: Armchair')
    await user.clear(price)
    await user.type(price, '300{Enter}')
    expect(store.getState().document.costs?.rates).toEqual({ 'item.armchair': 300 })
    expect(within(dialog).getByRole('row', { name: /Armchair/ })).toHaveTextContent('$600')

    await user.selectOptions(within(dialog).getByRole('combobox', { name: 'Currency' }), 'EUR')
    const contingency = within(dialog).getByLabelText('Contingency percent')
    await user.clear(contingency)
    await user.type(contingency, '20{Enter}')
    expect(store.getState().document.costs).toMatchObject({ currency: 'EUR', contingency: 20 })
    expect(within(dialog).getByText('Contingency (20%)')).toBeInTheDocument()

    await user.click(within(dialog).getByRole('button', { name: 'Reset prices' }))
    expect(store.getState().document.costs?.rates).toEqual({})
  })

  it('downloads the estimate as CSV', async () => {
    const { user } = renderShell()
    await user.click(screen.getByRole('button', { name: 'Cost estimate' }))
    await user.click(screen.getByRole('button', { name: 'Download CSV' }))
    expect(downloadBlob).toHaveBeenCalledWith(expect.any(Blob), 'lake-house-cost-estimate.csv')
  })
})
