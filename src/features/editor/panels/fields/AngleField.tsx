import { useState, type KeyboardEvent } from 'react'
import { Field, FieldError, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { parseAngle } from '@/features/editor/utils/units'

interface AngleFieldProps {
  id: string
  label: string
  /** Degrees. */
  value: number
  onCommit: (degrees: number) => void
}

function format(degrees: number): string {
  return `${Math.round(degrees * 10) / 10}°`
}

/** Rotation input in degrees; commits on Enter or blur, reverts on Escape. */
export function AngleField({ id, label, value, onCommit }: AngleFieldProps) {
  const formatted = format(value)
  const [draft, setDraft] = useState<string | null>(null)
  const [error, setError] = useState(false)

  const commit = () => {
    if (draft === null) return
    const parsed = parseAngle(draft)
    setDraft(null)
    setError(parsed === null)
    if (parsed !== null && Math.abs(parsed - value) > 1e-6) onCommit(parsed)
  }

  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'Enter') {
      commit()
      event.currentTarget.blur()
    } else if (event.key === 'Escape') {
      setDraft(null)
      setError(false)
      event.currentTarget.blur()
    }
  }

  return (
    <Field data-invalid={error} className="gap-1.5">
      <FieldLabel htmlFor={id} className="text-xs text-muted-foreground">
        {label}
      </FieldLabel>
      <Input
        id={id}
        value={draft ?? formatted}
        inputMode="decimal"
        autoComplete="off"
        aria-invalid={error}
        className="h-8 text-sm"
        onFocus={(event) => {
          setDraft(String(Math.round(value * 10) / 10))
          setError(false)
          event.currentTarget.select()
        }}
        onChange={(event) => {
          setDraft(event.target.value)
        }}
        onBlur={commit}
        onKeyDown={onKeyDown}
      />
      {error ? <FieldError className="text-xs">Enter an angle such as 90</FieldError> : null}
    </Field>
  )
}
