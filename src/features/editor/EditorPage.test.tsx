import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createMemoryRouter } from 'react-router'
import { RouterProvider } from 'react-router/dom'
import { describe, expect, it, vi } from 'vitest'
import { TooltipProvider } from '@/components/ui/tooltip'
import { EditorPage } from '@/features/editor/EditorPage'
import { getProject } from '@/lib/projects/repository'
import { singleFloorData } from '@/lib/projects/factory'
import { makeProject, makeSizedProject } from '@/test/fixtures'

vi.mock('@/features/editor/canvas2d/PlanCanvas', () => ({
  PlanCanvas: () => <div data-testid="plan-canvas" />,
}))
vi.mock('@/lib/projects/repository', () => ({
  getProject: vi.fn(),
  saveProjectData: vi.fn(() => Promise.resolve()),
}))

function renderAt(projectId: string) {
  const router = createMemoryRouter(
    [
      {
        path: '/editor/:projectId',
        element: (
          <TooltipProvider>
            <EditorPage />
          </TooltipProvider>
        ),
      },
      { path: '/dashboard', element: <p>Dashboard</p> },
    ],
    { initialEntries: [`/editor/${projectId}`] },
  )
  render(<RouterProvider router={router} />)
  return userEvent.setup()
}

describe('EditorPage', () => {
  it('loads the project and opens the editor', async () => {
    vi.mocked(getProject).mockResolvedValue(makeSizedProject({ id: 'p1', title: 'Garden studio' }))
    renderAt('p1')

    expect(screen.getByRole('status')).toHaveTextContent('Opening project…')
    expect(await screen.findByRole('heading', { name: 'Garden studio' })).toBeInTheDocument()
    expect(getProject).toHaveBeenCalledWith('p1')
    expect(screen.getByTestId('plan-canvas')).toBeInTheDocument()
    expect(document.title).toBe('Garden studio · SpacePlanner')
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('asks for the home size when an empty project opens', async () => {
    vi.mocked(getProject).mockResolvedValue(makeProject({ id: 'p1', title: 'Garden studio' }))
    const user = renderAt('p1')

    const dialog = await screen.findByRole('dialog', { name: 'Set up your home' })
    expect(dialog).toHaveTextContent(/import a floor plan image/i)
    await user.click(screen.getByRole('button', { name: 'Skip for now' }))
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Garden studio' })).toBeInTheDocument()
  })

  it('does not ask for a size when the plan already has walls', async () => {
    const data = singleFloorData({
      walls: [
        {
          id: 'w1',
          x1: 0,
          y1: 0,
          x2: 4,
          y2: 0,
          thickness: 0.15,
          height: 2.7,
          color: '#ffffff',
          texture: null,
        },
      ],
    })
    vi.mocked(getProject).mockResolvedValue(makeProject({ id: 'p1', title: 'Old plan', data }))
    renderAt('p1')

    expect(await screen.findByRole('heading', { name: 'Old plan' })).toBeInTheDocument()
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('explains when the project does not exist', async () => {
    vi.mocked(getProject).mockResolvedValue(null)
    const user = renderAt('missing')

    expect(await screen.findByRole('heading', { name: 'Project not found' })).toBeInTheDocument()
    await user.click(screen.getByRole('link', { name: 'Back to projects' }))
    expect(await screen.findByText('Dashboard')).toBeInTheDocument()
  })

  it('shows storage errors with a retry', async () => {
    vi.mocked(getProject)
      .mockRejectedValueOnce(new DOMException('blocked', 'InvalidStateError'))
      .mockResolvedValueOnce(makeSizedProject({ id: 'p1', title: 'Recovered' }))
    const user = renderAt('p1')

    expect(
      await screen.findByRole('heading', { name: "Your browser can't save projects" }),
    ).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Try again' }))
    expect(await screen.findByRole('heading', { name: 'Recovered' })).toBeInTheDocument()
  })
})
