import { Copy, Ellipsis, ExternalLink, Pencil, Trash2 } from 'lucide-react'
import { Link } from 'react-router'
import { paths } from '@/app/paths'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { ProjectThumbnail } from '@/features/dashboard/components/ProjectThumbnail'
import { formatRelativeTime } from '@/lib/format'
import type { Project } from '@/types/project'

export interface ProjectActions {
  onRename: (project: Project) => void
  onDuplicate: (project: Project) => void
  onDelete: (project: Project) => void
}

interface ProjectCardProps extends ProjectActions {
  project: Project
}

export function ProjectCard({ project, onRename, onDuplicate, onDelete }: ProjectCardProps) {
  const editorPath = paths.editor(project.id)

  return (
    <article className="group relative overflow-hidden rounded-xl border bg-card transition-shadow focus-within:ring-3 focus-within:ring-ring/50 hover:shadow-md">
      <Link to={editorPath} className="block outline-none">
        <ProjectThumbnail project={project} />
        <div className="space-y-0.5 border-t p-3 pr-12">
          <h3 className="truncate text-sm font-medium" title={project.title}>
            {project.title}
          </h3>
          <p className="text-xs text-muted-foreground">
            Edited{' '}
            <time dateTime={project.updatedAt.toISOString()}>
              {formatRelativeTime(project.updatedAt)}
            </time>
          </p>
        </div>
      </Link>

      <DropdownMenu modal={false}>
        <DropdownMenuTrigger asChild>
          <Button
            variant="ghost"
            size="icon-sm"
            className="absolute right-2 bottom-2.5"
            aria-label={`Actions for ${project.title}`}
          >
            <Ellipsis />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-44">
          <DropdownMenuItem asChild>
            <Link to={editorPath}>
              <ExternalLink />
              Open
            </Link>
          </DropdownMenuItem>
          <DropdownMenuItem
            onSelect={() => {
              onRename(project)
            }}
          >
            <Pencil />
            Rename
          </DropdownMenuItem>
          <DropdownMenuItem
            onSelect={() => {
              onDuplicate(project)
            }}
          >
            <Copy />
            Duplicate
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem
            variant="destructive"
            onSelect={() => {
              onDelete(project)
            }}
          >
            <Trash2 />
            Delete
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </article>
  )
}
