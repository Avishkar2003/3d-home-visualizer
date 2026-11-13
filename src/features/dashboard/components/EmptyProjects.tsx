import { FolderPlus, Plus } from 'lucide-react'
import { Button } from '@/components/ui/button'

interface EmptyProjectsProps {
  onCreate: () => void
}

export function EmptyProjects({ onCreate }: EmptyProjectsProps) {
  return (
    <div className="flex flex-col items-center rounded-xl border border-dashed border-foreground/15 bg-background px-4 py-16 text-center">
      <div className="mb-4 flex size-12 items-center justify-center rounded-xl bg-accent text-accent-foreground">
        <FolderPlus className="size-6" aria-hidden="true" />
      </div>
      <h2 className="font-heading text-lg font-semibold tracking-tight">No projects yet</h2>
      <p className="mt-1 max-w-sm text-sm text-pretty text-muted-foreground">
        Create your first floor plan. It&apos;s saved automatically in this browser.
      </p>
      <Button className="mt-6" onClick={onCreate}>
        <Plus data-icon="inline-start" />
        New project
      </Button>
    </div>
  )
}
