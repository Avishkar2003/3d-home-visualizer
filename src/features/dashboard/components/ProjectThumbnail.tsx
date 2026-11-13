import { PencilRuler } from 'lucide-react'
import type { Project } from '@/types/project'

interface ProjectThumbnailProps {
  project: Project
}

/** The plan image saved with the project (made on every save), or a drafting-paper placeholder. */
export function ProjectThumbnail({ project }: ProjectThumbnailProps) {
  if (project.thumbnailUrl) {
    return (
      <img
        src={project.thumbnailUrl}
        alt=""
        loading="lazy"
        decoding="async"
        className="aspect-4/3 w-full bg-muted object-cover"
      />
    )
  }

  const wallCount = project.data.floors.reduce((sum, floor) => sum + floor.walls.length, 0)
  return (
    <div className="flex aspect-4/3 w-full flex-col items-center justify-center gap-2 bg-grid text-muted-foreground">
      <PencilRuler className="size-7 opacity-60" aria-hidden="true" />
      <span className="text-xs">
        {wallCount === 0 ? 'Empty plan' : `${wallCount} ${wallCount === 1 ? 'wall' : 'walls'}`}
      </span>
    </div>
  )
}
