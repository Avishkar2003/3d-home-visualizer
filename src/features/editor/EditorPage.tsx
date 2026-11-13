import { FileQuestion } from 'lucide-react'
import { Link, useParams } from 'react-router'
import { paths } from '@/app/paths'
import { ErrorState } from '@/components/feedback/ErrorState'
import { FullPageLoader } from '@/components/feedback/FullPageLoader'
import { Button } from '@/components/ui/button'
import { EditorShell } from '@/features/editor/components/EditorShell'
import { MinWidthNotice } from '@/features/editor/components/MinWidthNotice'
import { EDITOR_MIN_WIDTH_QUERY } from '@/features/editor/constants'
import { useProject } from '@/features/editor/hooks/useProject'
import { EditorStoreProvider } from '@/features/editor/store/EditorStoreProvider'
import { useDocumentTitle } from '@/hooks/useDocumentTitle'
import { useMediaQuery } from '@/hooks/useMediaQuery'

function ProjectNotFound() {
  return (
    <main className="flex min-h-svh items-center justify-center bg-background px-6 text-center">
      <div className="max-w-sm">
        <FileQuestion className="mx-auto mb-4 size-10 text-muted-foreground" aria-hidden="true" />
        <h1 className="font-heading text-xl font-semibold tracking-tight">Project not found</h1>
        <p className="mt-2 text-sm text-pretty text-muted-foreground">
          It may have been deleted, or it was created in a different browser. Projects are stored in
          the browser where they were made.
        </p>
        <Button variant="outline" className="mt-6" asChild>
          <Link to={paths.dashboard}>Back to projects</Link>
        </Button>
      </div>
    </main>
  )
}

export function EditorPage() {
  const { projectId = '' } = useParams<{ projectId: string }>()
  const isWideEnough = useMediaQuery(EDITOR_MIN_WIDTH_QUERY)
  const project = useProject(projectId)
  useDocumentTitle(project.status === 'ready' ? project.project.title : 'Editor')

  if (!isWideEnough) return <MinWidthNotice />
  if (project.status === 'loading') return <FullPageLoader label="Opening project…" />
  if (project.status === 'not-found') return <ProjectNotFound />
  if (project.status === 'error') {
    return (
      <main className="flex min-h-svh items-center justify-center bg-background">
        <ErrorState error={project.error} onRetry={project.retry} />
      </main>
    )
  }

  return (
    <EditorStoreProvider key={project.project.id} project={project.project} promptSetup>
      <EditorShell />
    </EditorStoreProvider>
  )
}
