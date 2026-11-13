import { act, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createMemoryRouter, useParams } from 'react-router'
import { RouterProvider } from 'react-router/dom'
import { toast } from 'sonner'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { Toaster } from '@/components/ui/sonner'
import { DashboardPage } from '@/features/dashboard/pages/DashboardPage'
import { createEmptyProjectData } from '@/lib/projects/factory'
import {
  createProject,
  deleteProject,
  duplicateProject,
  renameProject,
  subscribeToProjects,
} from '@/lib/projects/repository'
import { makeProject, nth } from '@/test/fixtures'
import type { Project } from '@/types/project'

vi.mock('@/lib/projects/repository', () => ({
  subscribeToProjects: vi.fn(),
  createProject: vi.fn(),
  renameProject: vi.fn(),
  duplicateProject: vi.fn(),
  deleteProject: vi.fn(),
}))

const BEACH_HOUSE = makeProject({ id: 'p1', title: 'Beach house' })
const LOFT = makeProject({
  id: 'p2',
  title: 'City loft',
  updatedAt: new Date(Date.now() - 3 * 24 * 60 * 60 * 1000),
})

let emitProjects: (projects: Project[]) => void = () => undefined
let emitError: (error: unknown) => void = () => undefined

function quotaExceeded() {
  return new DOMException('The quota has been exceeded.', 'QuotaExceededError')
}

function storageUnavailable() {
  return new DOMException('IndexedDB is disabled.', 'InvalidStateError')
}

function EditorProbe() {
  const { projectId } = useParams()
  return <p>Editor for {projectId}</p>
}

function renderDashboard() {
  const router = createMemoryRouter(
    [
      { path: '/dashboard', element: <DashboardPage /> },
      { path: '/editor/:projectId', element: <EditorProbe /> },
    ],
    { initialEntries: ['/dashboard'] },
  )
  render(
    <>
      <RouterProvider router={router} />
      <Toaster />
    </>,
  )
  return { user: userEvent.setup() }
}

async function renderWithProjects(projects: Project[]) {
  const result = renderDashboard()
  act(() => {
    emitProjects(projects)
  })
  if (projects.length > 0) await screen.findByRole('list', { name: 'Projects' })
  return result
}

async function openCardMenu(user: ReturnType<typeof userEvent.setup>, title: string) {
  await user.click(screen.getByRole('button', { name: `Actions for ${title}` }))
  return screen.findByRole('menu')
}

beforeEach(() => {
  vi.mocked(subscribeToProjects).mockImplementation((onNext, onError) => {
    emitProjects = onNext
    emitError = onError
    return () => undefined
  })
  vi.mocked(createProject).mockResolvedValue('new-project')
  vi.mocked(renameProject).mockResolvedValue()
  vi.mocked(duplicateProject).mockResolvedValue('copy-project')
  vi.mocked(deleteProject).mockResolvedValue()
})

// Sonner keeps toasts in module state; clear them so tests don't see each other's.
afterEach(() => {
  toast.dismiss()
})

describe('DashboardPage', () => {
  it('shows a skeleton until projects arrive, then lists them', async () => {
    renderDashboard()
    expect(screen.getByRole('status', { name: 'Loading projects' })).toBeInTheDocument()
    expect(subscribeToProjects).toHaveBeenCalledWith(expect.any(Function), expect.any(Function))

    act(() => {
      emitProjects([BEACH_HOUSE, LOFT])
    })

    const list = await screen.findByRole('list', { name: 'Projects' })
    const cards = within(list).getAllByRole('listitem')
    expect(cards).toHaveLength(2)
    expect(within(nth(cards, 0)).getByText('Beach house')).toBeInTheDocument()
    expect(within(nth(cards, 0)).getByText('5 minutes ago')).toBeInTheDocument()
    expect(within(nth(cards, 1)).getByText('3 days ago')).toBeInTheDocument()
    expect(screen.getByText('2 projects')).toBeInTheDocument()
    expect(screen.getByText(/saved in this browser only/i)).toBeInTheDocument()
  })

  it('links each card to its editor', async () => {
    await renderWithProjects([BEACH_HOUSE])
    expect(screen.getByRole('link', { name: /beach house/i })).toHaveAttribute('href', '/editor/p1')
  })

  it('creates a project from the empty state and opens it', async () => {
    const { user } = await renderWithProjects([])

    expect(await screen.findByRole('heading', { name: 'No projects yet' })).toBeInTheDocument()
    // [0] is the header button, [1] the empty-state call to action.
    await user.click(nth(screen.getAllByRole('button', { name: 'New project' }), 1))

    const dialog = await screen.findByRole('dialog', { name: 'New project' })
    const titleInput = within(dialog).getByLabelText('Project name')
    expect(titleInput).toHaveValue('Untitled project')

    await user.clear(titleInput)
    await user.type(titleInput, '  Garden studio  ')
    await user.click(within(dialog).getByRole('radio', { name: /feet/i }))
    await user.click(within(dialog).getByRole('button', { name: 'Create project' }))

    expect(createProject).toHaveBeenCalledWith({
      title: 'Garden studio',
      data: createEmptyProjectData('ft'),
    })
    expect(await screen.findByText('Editor for new-project')).toBeInTheDocument()
  })

  it('validates the project name before creating', async () => {
    const { user } = await renderWithProjects([BEACH_HOUSE])

    await user.click(screen.getByRole('button', { name: 'New project' }))
    const dialog = await screen.findByRole('dialog', { name: 'New project' })
    await user.clear(within(dialog).getByLabelText('Project name'))
    await user.click(within(dialog).getByRole('button', { name: 'Create project' }))

    expect(await within(dialog).findByText('Enter a project name')).toBeInTheDocument()
    expect(createProject).not.toHaveBeenCalled()
  })

  it('renames a project from the card menu', async () => {
    const { user } = await renderWithProjects([BEACH_HOUSE])

    const menu = await openCardMenu(user, 'Beach house')
    await user.click(within(menu).getByRole('menuitem', { name: 'Rename' }))

    const dialog = await screen.findByRole('dialog', { name: 'Rename project' })
    const input = within(dialog).getByLabelText('Project name')
    expect(input).toHaveValue('Beach house')
    await user.clear(input)
    await user.type(input, 'Lake cabin')
    await user.click(within(dialog).getByRole('button', { name: 'Save' }))

    expect(renameProject).toHaveBeenCalledWith('p1', 'Lake cabin')
    expect(await screen.findByText('Project renamed')).toBeInTheDocument()
    await waitFor(() => {
      expect(screen.queryByRole('dialog', { name: 'Rename project' })).not.toBeInTheDocument()
    })
  })

  it('keeps the rename dialog open and explains failures', async () => {
    vi.mocked(renameProject).mockRejectedValue(quotaExceeded())
    const { user } = await renderWithProjects([BEACH_HOUSE])

    const menu = await openCardMenu(user, 'Beach house')
    await user.click(within(menu).getByRole('menuitem', { name: 'Rename' }))
    const dialog = await screen.findByRole('dialog', { name: 'Rename project' })
    await user.type(within(dialog).getByLabelText('Project name'), ' 2')
    await user.click(within(dialog).getByRole('button', { name: 'Save' }))

    expect(await screen.findByText('Out of storage space')).toBeInTheDocument()
    expect(screen.getByRole('dialog', { name: 'Rename project' })).toBeInTheDocument()
  })

  it('duplicates a project', async () => {
    const { user } = await renderWithProjects([BEACH_HOUSE])

    const menu = await openCardMenu(user, 'Beach house')
    await user.click(within(menu).getByRole('menuitem', { name: 'Duplicate' }))

    expect(duplicateProject).toHaveBeenCalledWith(BEACH_HOUSE)
    expect(await screen.findByText('Project duplicated')).toBeInTheDocument()
  })

  it('deletes a project only after confirmation', async () => {
    const { user } = await renderWithProjects([BEACH_HOUSE])

    const menu = await openCardMenu(user, 'Beach house')
    await user.click(within(menu).getByRole('menuitem', { name: 'Delete' }))

    const dialog = await screen.findByRole('alertdialog', { name: 'Delete this project?' })
    expect(
      within(dialog).getByText(/“Beach house” will be permanently deleted/),
    ).toBeInTheDocument()
    expect(deleteProject).not.toHaveBeenCalled()

    await user.click(within(dialog).getByRole('button', { name: 'Delete' }))

    expect(deleteProject).toHaveBeenCalledWith('p1')
    expect(await screen.findByText('Deleted “Beach house”')).toBeInTheDocument()
  })

  it('does not delete when the confirmation is cancelled', async () => {
    const { user } = await renderWithProjects([BEACH_HOUSE])

    const menu = await openCardMenu(user, 'Beach house')
    await user.click(within(menu).getByRole('menuitem', { name: 'Delete' }))
    const dialog = await screen.findByRole('alertdialog')
    await user.click(within(dialog).getByRole('button', { name: 'Cancel' }))

    await waitFor(() => {
      expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument()
    })
    expect(deleteProject).not.toHaveBeenCalled()
  })

  it('shows storage errors with a working retry', async () => {
    const { user } = renderDashboard()
    act(() => {
      emitError(storageUnavailable())
    })

    expect(
      await screen.findByRole('heading', { name: "Your browser can't save projects" }),
    ).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'New project' })).toBeDisabled()

    await user.click(screen.getByRole('button', { name: 'Try again' }))

    expect(subscribeToProjects).toHaveBeenCalledTimes(2)
    expect(screen.getByRole('status', { name: 'Loading projects' })).toBeInTheDocument()
  })

  it('shows a toast when creating fails', async () => {
    vi.mocked(createProject).mockRejectedValue(quotaExceeded())
    const { user } = await renderWithProjects([BEACH_HOUSE])

    await user.click(screen.getByRole('button', { name: 'New project' }))
    const dialog = await screen.findByRole('dialog', { name: 'New project' })
    await user.click(within(dialog).getByRole('button', { name: 'Create project' }))

    expect(await screen.findByText('Out of storage space')).toBeInTheDocument()
    expect(screen.queryByText(/Editor for/)).not.toBeInTheDocument()
  })
})
