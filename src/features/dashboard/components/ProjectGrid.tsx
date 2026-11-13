import type { ReactNode } from 'react'
import { ProjectCard, type ProjectActions } from '@/features/dashboard/components/ProjectCard'
import { Skeleton } from '@/components/ui/skeleton'
import type { Project } from '@/types/project'

// Explicit grid-cols-1 (minmax(0,1fr)) so long, truncated titles can't widen the track on mobile.
const GRID_CLASSES = 'grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4'

interface ProjectGridProps extends ProjectActions {
  projects: readonly Project[]
}

export function ProjectGrid({ projects, ...actions }: ProjectGridProps) {
  return (
    <ul aria-label="Projects" className={GRID_CLASSES}>
      {projects.map((project) => (
        <li key={project.id}>
          <ProjectCard project={project} {...actions} />
        </li>
      ))}
    </ul>
  )
}

export function ProjectGridSkeleton({ count = 8 }: { count?: number }) {
  const cards: ReactNode[] = []
  for (let index = 0; index < count; index += 1) {
    cards.push(
      <div key={index} className="overflow-hidden rounded-xl border bg-card">
        <Skeleton className="aspect-4/3 w-full rounded-none" />
        <div className="space-y-2 border-t p-3">
          <Skeleton className="h-4 w-2/3" />
          <Skeleton className="h-3 w-1/3" />
        </div>
      </div>,
    )
  }

  return (
    <div role="status" aria-label="Loading projects" className={GRID_CLASSES}>
      {cards}
    </div>
  )
}
