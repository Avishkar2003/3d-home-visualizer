import { useState } from 'react'
import { HardDrive, Plus } from 'lucide-react'
import { toast } from 'sonner'
import { ErrorState } from '@/components/feedback/ErrorState'
import { Button } from '@/components/ui/button'
import { DeleteProjectDialog } from '@/features/dashboard/components/DeleteProjectDialog'
import { EmptyProjects } from '@/features/dashboard/components/EmptyProjects'
import { NewProjectDialog } from '@/features/dashboard/components/NewProjectDialog'
import { ProjectGrid, ProjectGridSkeleton } from '@/features/dashboard/components/ProjectGrid'
import { RenameProjectDialog } from '@/features/dashboard/components/RenameProjectDialog'
import { useProjects } from '@/features/dashboard/hooks/useProjects'
import { useDocumentTitle } from '@/hooks/useDocumentTitle'
import { duplicateProject } from '@/lib/projects/repository'
import { describeStorageError } from '@/lib/storage/errors'
import type { Project } from '@/types/project'

type DialogKind = 'create' | 'rename' | 'delete'

interface DialogState {
  kind: DialogKind | null
  /** Target of rename/delete; kept after closing so exit animations keep their content. */
  project: Project | null
}

export function DashboardPage() {
  useDocumentTitle('Projects')
  const projects = useProjects()
  const [dialog, setDialog] = useState<DialogState>({ kind: null, project: null })

  const openDialog = (kind: DialogKind, project: Project | null = null) => {
    setDialog({ kind, project })
  }
  const handleOpenChange = (open: boolean) => {
    if (!open) setDialog((current) => ({ ...current, kind: null }))
  }

  const handleDuplicate = (project: Project) => {
    toast.promise(duplicateProject(project), {
      loading: 'Duplicating…',
      success: 'Project duplicated',
      error: (error: unknown) => describeStorageError(error).message,
    })
  }

  const renderContent = () => {
    if (projects.status === 'error') {
      return <ErrorState error={projects.error} onRetry={projects.retry} />
    }
    if (projects.status === 'loading') {
      return <ProjectGridSkeleton />
    }
    if (projects.projects.length === 0) {
      return (
        <EmptyProjects
          onCreate={() => {
            openDialog('create')
          }}
        />
      )
    }
    return (
      <ProjectGrid
        projects={projects.projects}
        onRename={(project) => {
          openDialog('rename', project)
        }}
        onDuplicate={handleDuplicate}
        onDelete={(project) => {
          openDialog('delete', project)
        }}
      />
    )
  }

  const count = projects.status === 'ready' ? projects.projects.length : 0

  return (
    <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-heading text-2xl font-semibold tracking-tight">Your projects</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            {count > 0
              ? `${count} ${count === 1 ? 'project' : 'projects'}`
              : 'Create, open and manage your floor plans.'}
          </p>
        </div>
        <Button
          onClick={() => {
            openDialog('create')
          }}
          disabled={projects.status === 'error'}
        >
          <Plus data-icon="inline-start" />
          New project
        </Button>
      </div>

      <p className="mt-4 flex items-start gap-2 rounded-lg border bg-background px-3 py-2 text-xs text-muted-foreground">
        <HardDrive className="mt-px size-3.5 shrink-0" aria-hidden="true" />
        <span>
          Projects are saved in this browser only. Clearing your browser&apos;s site data deletes
          them, and they won&apos;t appear in other browsers or devices.
        </span>
      </p>

      <div className="mt-8">{renderContent()}</div>

      <NewProjectDialog open={dialog.kind === 'create'} onOpenChange={handleOpenChange} />
      <RenameProjectDialog
        project={dialog.project}
        open={dialog.kind === 'rename'}
        onOpenChange={handleOpenChange}
      />
      <DeleteProjectDialog
        project={dialog.project}
        open={dialog.kind === 'delete'}
        onOpenChange={handleOpenChange}
      />
    </div>
  )
}
