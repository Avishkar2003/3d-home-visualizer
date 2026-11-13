import { standardSchemaResolver } from '@hookform/resolvers/standard-schema'
import { LoaderCircle } from 'lucide-react'
import { Controller, useForm } from 'react-hook-form'
import { useNavigate } from 'react-router'
import { toast } from 'sonner'
import * as z from 'zod/mini'
import { paths } from '@/app/paths'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import {
  Field,
  FieldContent,
  FieldDescription,
  FieldGroup,
  FieldLabel,
  FieldLegend,
  FieldSet,
  FieldTitle,
} from '@/components/ui/field'
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group'
import { ProjectTitleField } from '@/features/dashboard/components/ProjectTitleField'
import { createEmptyProjectData, DEFAULT_PROJECT_TITLE } from '@/lib/projects/factory'
import { createProject } from '@/lib/projects/repository'
import { projectTitleSchema, unitSchema } from '@/lib/projects/schema'
import { describeStorageError } from '@/lib/storage/errors'
import type { Unit } from '@/types/project'

const newProjectSchema = z.object({ title: projectTitleSchema, unit: unitSchema })
type NewProjectInput = z.input<typeof newProjectSchema>
type NewProjectOutput = z.output<typeof newProjectSchema>

const UNIT_OPTIONS: readonly { value: Unit; label: string; example: string }[] = [
  { value: 'm', label: 'Meters', example: 'e.g. 3.50 m' },
  { value: 'ft', label: 'Feet', example: 'e.g. 11′ 6″' },
]

interface NewProjectDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
}

export function NewProjectDialog({ open, onOpenChange }: NewProjectDialogProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>New project</DialogTitle>
          <DialogDescription>
            Start from a blank plan. You can switch units later.
          </DialogDescription>
        </DialogHeader>
        <NewProjectForm
          onCancel={() => {
            onOpenChange(false)
          }}
        />
      </DialogContent>
    </Dialog>
  )
}

interface NewProjectFormProps {
  onCancel: () => void
}

function NewProjectForm({ onCancel }: NewProjectFormProps) {
  const navigate = useNavigate()
  const form = useForm<NewProjectInput, unknown, NewProjectOutput>({
    resolver: standardSchemaResolver(newProjectSchema),
    defaultValues: { title: DEFAULT_PROJECT_TITLE, unit: 'm' },
  })
  const { isSubmitting } = form.formState

  const onSubmit = form.handleSubmit(async ({ title, unit }) => {
    try {
      const projectId = await createProject({ title, data: createEmptyProjectData(unit) })
      toast.success('Project created')
      await navigate(paths.editor(projectId))
    } catch (error) {
      const { title: errorTitle, message } = describeStorageError(error)
      toast.error(errorTitle, { description: message })
    }
  })

  return (
    <form onSubmit={onSubmit} noValidate>
      <FieldGroup>
        <ProjectTitleField control={form.control} name="title" id="new-project-title" />
        <Controller
          control={form.control}
          name="unit"
          render={({ field }) => (
            <FieldSet>
              <FieldLegend variant="label">Units</FieldLegend>
              <RadioGroup
                name={field.name}
                value={field.value}
                onValueChange={field.onChange}
                className="grid-cols-2"
              >
                {UNIT_OPTIONS.map((option) => (
                  <FieldLabel key={option.value} htmlFor={`new-project-unit-${option.value}`}>
                    <Field orientation="horizontal">
                      <RadioGroupItem
                        value={option.value}
                        id={`new-project-unit-${option.value}`}
                      />
                      <FieldContent>
                        <FieldTitle>{option.label}</FieldTitle>
                        <FieldDescription>{option.example}</FieldDescription>
                      </FieldContent>
                    </Field>
                  </FieldLabel>
                ))}
              </RadioGroup>
            </FieldSet>
          )}
        />
      </FieldGroup>
      <DialogFooter className="mt-6">
        <Button type="button" variant="outline" onClick={onCancel} disabled={isSubmitting}>
          Cancel
        </Button>
        <Button type="submit" disabled={isSubmitting}>
          {isSubmitting ? <LoaderCircle className="animate-spin" data-icon="inline-start" /> : null}
          Create project
        </Button>
      </DialogFooter>
    </form>
  )
}
