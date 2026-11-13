import { act, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createMemoryRouter } from 'react-router'
import { RouterProvider } from 'react-router/dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { routes } from '@/app/router'
import { getProject, subscribeToProjects } from '@/lib/projects/repository'
import { makeProject, makeSizedProject } from '@/test/fixtures'
import type { Project } from '@/types/project'

// Konva needs a real <canvas>; the canvas has its own tests.
vi.mock('@/features/editor/canvas2d/PlanCanvas', () => ({
  PlanCanvas: () => <div data-testid="plan-canvas" />,
}))
// WebGL isn't available in jsdom; the 3D scene is checked in a real browser.
vi.mock('@/features/editor/view3d/View3D', () => ({
  default: () => <div data-testid="view-3d" />,
}))
vi.mock('@/lib/projects/repository', () => ({
  getProject: vi.fn(),
  saveProjectData: vi.fn(() => Promise.resolve()),
  subscribeToProjects: vi.fn(),
  createProject: vi.fn(),
  renameProject: vi.fn(),
  duplicateProject: vi.fn(),
  deleteProject: vi.fn(),
}))

let emitProjects: (projects: Project[]) => void = () => undefined

beforeEach(() => {
  vi.mocked(subscribeToProjects).mockImplementation((onNext) => {
    emitProjects = onNext
    return () => undefined
  })
  // Sized projects open straight to the plan (no home size prompt).
  vi.mocked(getProject).mockImplementation((id) =>
    Promise.resolve(makeSizedProject({ id, title: `Project ${id}` })),
  )
})

function renderRoute(path: string) {
  const router = createMemoryRouter(routes, { initialEntries: [path] })
  render(<RouterProvider router={router} />)
  return router
}

describe('app routes', () => {
  it('renders the landing page in the light theme', async () => {
    renderRoute('/')

    expect(
      await screen.findByRole('heading', { level: 1, name: /design your space in 2d/i }),
    ).toBeInTheDocument()
    const ctas = screen.getAllByRole('link', { name: /start designing free/i })
    expect(ctas.length).toBeGreaterThan(0)
    for (const cta of ctas) {
      expect(cta).toHaveAttribute('href', '/dashboard')
    }
    expect(document.documentElement).not.toHaveClass('dark')
    expect(document.title).toBe('SpacePlanner: free 2D/3D floor planner')
  })

  it('renders the 404 page inside the marketing layout for unknown URLs', async () => {
    renderRoute('/this/does/not/exist')

    expect(await screen.findByRole('heading', { name: /page not found/i })).toBeInTheDocument()
    expect(screen.getByRole('navigation', { name: 'Main' })).toBeInTheDocument()
  })

  it.each(['/login', '/signup', '/reset-password'])(
    'has no login route at %s (no accounts)',
    async (path) => {
      renderRoute(path)
      expect(await screen.findByRole('heading', { name: /page not found/i })).toBeInTheDocument()
    },
  )

  it('renders the gallery placeholder', async () => {
    renderRoute('/gallery')
    expect(
      await screen.findByRole('heading', { level: 1, name: /community gallery/i }),
    ).toBeInTheDocument()
    expect(document.documentElement).not.toHaveClass('dark')
  })

  it('renders the editor shell in the dark theme', async () => {
    renderRoute('/editor/abc123')

    expect(await screen.findByRole('toolbar', { name: /drawing tools/i })).toBeInTheDocument()
    expect(screen.getByRole('complementary', { name: 'Library' })).toBeInTheDocument()
    expect(screen.getByRole('complementary', { name: 'Properties' })).toBeInTheDocument()
    expect(screen.getByRole('main', { name: 'Plan editor' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Project abc123' })).toBeInTheDocument()
    expect(document.documentElement).toHaveClass('dark')
  })

  it('shows a notice instead of the editor on screens narrower than 1024px', async () => {
    vi.stubGlobal('innerWidth', 800)
    renderRoute('/editor/abc123')

    expect(
      await screen.findByRole('heading', { name: /needs a bigger screen/i }),
    ).toBeInTheDocument()
    expect(screen.queryByRole('toolbar')).not.toBeInTheDocument()
  })

  it('renders the shared view in the dark theme', async () => {
    renderRoute('/view/xyz')

    expect(
      await screen.findByRole('heading', { name: /shared 3d walkthrough/i }),
    ).toBeInTheDocument()
    expect(document.documentElement).toHaveClass('dark')
  })

  it('opens a project from the dashboard and switches to the dark editor', async () => {
    const user = userEvent.setup()
    renderRoute('/dashboard')

    expect(await screen.findByRole('heading', { name: 'Your projects' })).toBeInTheDocument()
    act(() => {
      emitProjects([makeProject({ id: 'p1', title: 'Beach house' })])
    })
    expect(document.documentElement).not.toHaveClass('dark')

    await user.click(await screen.findByRole('link', { name: /beach house/i }))

    expect(await screen.findByRole('toolbar', { name: /drawing tools/i })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Project p1' })).toBeInTheDocument()
    expect(document.documentElement).toHaveClass('dark')
  })

  it('opens the lazily loaded 3D view and returns to 2D', async () => {
    const user = userEvent.setup()
    renderRoute('/editor/abc123')

    await user.click(await screen.findByRole('button', { name: '3D' }))
    expect(await screen.findByTestId('view-3d')).toBeInTheDocument()
    expect(screen.queryByTestId('plan-canvas')).not.toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: '2D' }))
    expect(await screen.findByTestId('plan-canvas')).toBeInTheDocument()
  })
})
