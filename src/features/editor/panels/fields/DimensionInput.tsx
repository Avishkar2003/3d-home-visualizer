import { Field, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'

interface DimensionInputProps {
  id: string
  label: string
  value: string
  placeholder?: string
  invalid?: boolean
  autoFocus?: boolean
  onChange: (value: string) => void
}

/** A free-text length input for forms (parsed with `parseLength` on submit). */
export function DimensionInput({
  id,
  label,
  value,
  placeholder,
  invalid = false,
  autoFocus = false,
  onChange,
}: DimensionInputProps) {
  return (
    <Field data-invalid={invalid} className="gap-1.5">
      <FieldLabel htmlFor={id}>{label}</FieldLabel>
      <Input
        id={id}
        value={value}
        placeholder={placeholder}
        inputMode="decimal"
        autoComplete="off"
        autoFocus={autoFocus}
        aria-invalid={invalid}
        onChange={(event) => {
          onChange(event.target.value)
        }}
      />
    </Field>
  )
}
