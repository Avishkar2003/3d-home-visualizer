import { standardSchemaResolver } from '@hookform/resolvers/standard-schema'
import { LoaderCircle } from 'lucide-react'
import { useForm } from 'react-hook-form'
import { toast } from 'sonner'
import * as z from 'zod/mini'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { ProjectTitleField } from '@/features/dashboard/components/ProjectTitleField'
import { describeStorageError } from '@/lib/storage/errors'
import { renameProject } from '@/lib/projects/repository'
import { projectTitleSchema } from '@/lib/projects/schema'
import type { Project } from '@/types/project'

const renameSchema = z.object({ title: projectTitleSchema })
type RenameInput = z.input<typeof renameSchema>
type RenameOutput = z.output<typeof renameSchema>

interface RenameProjectDialogProps {
  /** Kept while closing so the content doesn't blank out during the exit animation. */
  project: Project | null
  open: boolean
  onOpenChange: (open: boolean) => void
}

export function RenameProjectDialog({ project, open, onOpenChange }: RenameProjectDialogProps) {
  const close = () => {
    onOpenChange(false)
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Rename project</DialogTitle>
          <DialogDescription className="sr-only">
            Enter a new name for this project.
          </DialogDescription>
        </DialogHeader>
        {project ? <RenameForm key={project.id} project={project} onDone={close} /> : null}
      </DialogContent>
    </Dialog>
  )
}

interface RenameFormProps {
  project: Project
  onDone: () => void
}

function RenameForm({ project, onDone }: RenameFormProps) {
  const form = useForm<RenameInput, unknown, RenameOutput>({
    resolver: standardSchemaResolver(renameSchema),
    defaultValues: { title: project.title },
  })
  const { isSubmitting } = form.formState

  const onSubmit = form.handleSubmit(async ({ title }) => {
    if (title === project.title) {
      onDone()
      return
    }
    try {
      await renameProject(project.id, title)
      toast.success('Project renamed')
      onDone()
    } catch (error) {
      const { title: errorTitle, message } = describeStorageError(error)
      toast.error(errorTitle, { description: message })
    }
  })

  return (
    <form onSubmit={onSubmit} noValidate>
      <ProjectTitleField control={form.control} name="title" id="rename-project-title" />
      <DialogFooter className="mt-6">
        <Button type="button" variant="outline" onClick={onDone} disabled={isSubmitting}>
          Cancel
        </Button>
        <Button type="submit" disabled={isSubmitting}>
          {isSubmitting ? <LoaderCircle className="animate-spin" data-icon="inline-start" /> : null}
          Save
        </Button>
      </DialogFooter>
    </form>
  )
}
