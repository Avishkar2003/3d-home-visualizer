import { Eye } from 'lucide-react'
import { Link, useParams } from 'react-router'
import { paths } from '@/app/paths'
import { PhasePlaceholder } from '@/components/layout/PhasePlaceholder'
import { Button } from '@/components/ui/button'
import { useDocumentTitle } from '@/hooks/useDocumentTitle'

/** Public, read-only 3D walkthrough of a shared project. Dark theme. */
export function SharedViewPage() {
  const { projectId = '' } = useParams<{ projectId: string }>()
  useDocumentTitle('Shared design')

  return (
    <main className="flex min-h-svh items-center justify-center bg-background">
      <PhasePlaceholder
        icon={Eye}
        phase={4}
        title="Shared 3D walkthrough"
        description={
          <>
            Anyone with the link will be able to explore project{' '}
            <code className="rounded bg-muted px-1 py-0.5 font-mono text-xs break-all">
              {projectId}
            </code>{' '}
            in 3D, read-only.
          </>
        }
      >
        <Button variant="outline" asChild>
          <Link to={paths.home}>Go to SpacePlanner</Link>
        </Button>
      </PhasePlaceholder>
    </main>
  )
}
