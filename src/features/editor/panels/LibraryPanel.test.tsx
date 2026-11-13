import { createEvent, fireEvent, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import { FURNITURE_DRAG_TYPE, getDraggedCatalogItem } from '@/features/editor/catalog/catalogDrag'
import { LibraryPanel } from '@/features/editor/panels/LibraryPanel'
import { createEditorStore } from '@/features/editor/store/editorStore'
import { EditorStoreProvider } from '@/features/editor/store/EditorStoreProvider'
import { makeProject } from '@/test/fixtures'

function setup() {
  const project = makeProject()
  const store = createEditorStore(project)
  // An 800 × 600 canvas showing world (0, 0) at its top-left, 100 px/m.
  store.getState().setCanvasSize(800, 600)
  store.getState().setViewport({ x: 0, y: 0, scale: 100 })
  render(
    <EditorStoreProvider project={project} store={store}>
      <LibraryPanel />
    </EditorStoreProvider>,
  )
  const list = () => screen.queryByRole('list', { name: 'Furniture' })
  const items = () => (list() ? within(list() as HTMLElement).getAllByRole('button') : [])
  return { store, user: userEvent.setup(), items }
}

describe('LibraryPanel', () => {
  it('lists all 31 items (furniture and a staircase) with their sizes', () => {
    const { items } = setup()
    expect(items()).toHaveLength(31)
    expect(screen.getByRole('button', { name: /^Sofa/ })).toHaveTextContent('2.10 m × 0.92 m')
  })

  it('filters by search text and category', async () => {
    const { user, items } = setup()
    await user.type(screen.getByRole('searchbox', { name: 'Search furniture' }), 'couch')
    expect(items().map((b) => b.textContent)).toEqual([
      expect.stringContaining('Sofa'),
      expect.stringContaining('Loveseat'),
    ])
    await user.click(screen.getByRole('button', { name: 'Clear search' }))
    await user.click(screen.getByRole('radio', { name: 'Bathroom' }))
    expect(items()).toHaveLength(5)
  })

  it('shows an empty state with a way back', async () => {
    const { user, items } = setup()
    await user.type(screen.getByRole('searchbox', { name: 'Search furniture' }), 'spaceship')
    expect(screen.getByText('Nothing matches “spaceship”.')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Show all items' }))
    expect(items()).toHaveLength(31)
  })

  it('adds an item in the middle of the view on click', async () => {
    const { store, user } = setup()
    await user.click(screen.getByRole('button', { name: /^Armchair/ }))
    const [item] = store.getState().data.furniture
    expect(item?.itemId).toBe('armchair')
    expect(item?.x).toBeCloseTo(4)
    expect(item?.y).toBeCloseTo(3)
    expect(store.getState().selection).toEqual([item?.id])
  })

  it('starts a drag with the item ID', () => {
    setup()
    const button = screen.getByRole('button', { name: /^Desk/ })
    const data = new Map<string, string>()
    const dataTransfer = {
      setData: (type: string, value: string) => data.set(type, value),
      effectAllowed: 'none',
    }
    fireEvent(button, Object.assign(createEvent.dragStart(button), { dataTransfer }))
    expect(data.get(FURNITURE_DRAG_TYPE)).toBe('desk')
    expect(getDraggedCatalogItem()).toBe('desk')
    fireEvent.dragEnd(button)
    expect(getDraggedCatalogItem()).toBeNull()
  })
})
