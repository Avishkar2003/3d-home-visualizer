import { Controller, type Control, type FieldValues, type Path } from 'react-hook-form'
import { Field, FieldError, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'

interface ProjectTitleFieldProps<T extends FieldValues> {
  control: Control<T>
  name: Path<T>
  id: string
}

/** Project name input wired to React Hook Form, with inline validation errors. */
export function ProjectTitleField<T extends FieldValues>({
  control,
  name,
  id,
}: ProjectTitleFieldProps<T>) {
  return (
    <Controller
      control={control}
      name={name}
      render={({ field, fieldState }) => (
        <Field data-invalid={fieldState.invalid}>
          <FieldLabel htmlFor={id}>Project name</FieldLabel>
          <Input
            {...field}
            id={id}
            autoComplete="off"
            aria-invalid={fieldState.invalid}
            onFocus={(event) => {
              event.currentTarget.select()
            }}
          />
          {fieldState.error ? <FieldError errors={[fieldState.error]} /> : null}
        </Field>
      )}
    />
  )
}
