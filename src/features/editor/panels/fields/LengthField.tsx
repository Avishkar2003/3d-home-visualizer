import { useState, type KeyboardEvent } from 'react'
import { Field, FieldError, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { formatLength, parseLength } from '@/features/editor/utils/units'
import type { Unit } from '@/types/project'

interface LengthFieldProps {
  id: string
  label: string
  /** Current value in meters. */
  value: number
  unit: Unit
  min: number
  max: number
  onCommit: (meters: number) => void
}

/**
 * Length input that accepts "3.5", "350 cm", "10' 6\"" etc. Commits on Enter
 * or blur (one undo step), reverts on Escape or invalid input.
 */
export function LengthField({ id, label, value, unit, min, max, onCommit }: LengthFieldProps) {
  const formatted = formatLength(value, unit)
  const [draft, setDraft] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  const commit = () => {
    if (draft === null) return
    const parsed = parseLength(draft, unit)
    setDraft(null)
    if (parsed === null) {
      setError(
        unit === 'm' ? 'Enter a length such as 3.5 or 350 cm' : 'Enter a length such as 10′ 6″',
      )
      return
    }
    if (parsed < min - 1e-9 || parsed > max + 1e-9) {
      setError(`Use ${formatLength(min, unit)} to ${formatLength(max, unit)}`)
      return
    }
    setError(null)
    if (Math.abs(parsed - value) > 1e-6) onCommit(parsed)
  }

  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'Enter') {
      commit()
      event.currentTarget.blur()
    } else if (event.key === 'Escape') {
      setDraft(null)
      setError(null)
      event.currentTarget.blur()
    }
  }

  return (
    <Field data-invalid={error !== null} className="gap-1.5">
      <FieldLabel htmlFor={id} className="text-xs text-muted-foreground">
        {label}
      </FieldLabel>
      <Input
        id={id}
        value={draft ?? formatted}
        inputMode="decimal"
        autoComplete="off"
        aria-invalid={error !== null}
        className="h-8 text-sm"
        onFocus={(event) => {
          setDraft(formatted)
          setError(null)
          event.currentTarget.select()
        }}
        onChange={(event) => {
          setDraft(event.target.value)
        }}
        onBlur={commit}
        onKeyDown={onKeyDown}
      />
      {error ? <FieldError className="text-xs">{error}</FieldError> : null}
    </Field>
  )
}
