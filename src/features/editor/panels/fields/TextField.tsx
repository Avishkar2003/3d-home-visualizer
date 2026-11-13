import { useState, type KeyboardEvent } from 'react'
import { Field, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'

interface TextFieldProps {
  id: string
  label: string
  value: string
  maxLength?: number
  onCommit: (value: string) => void
}

/** Text input that commits on Enter or blur and reverts on Escape or when emptied. */
export function TextField({ id, label, value, maxLength, onCommit }: TextFieldProps) {
  const [draft, setDraft] = useState<string | null>(null)

  const commit = () => {
    if (draft === null) return
    const next = draft.trim()
    setDraft(null)
    if (next && next !== value) onCommit(next)
  }

  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'Enter') {
      commit()
      event.currentTarget.blur()
    } else if (event.key === 'Escape') {
      setDraft(null)
      event.currentTarget.blur()
    }
  }

  return (
    <Field className="gap-1.5">
      <FieldLabel htmlFor={id} className="text-xs text-muted-foreground">
        {label}
      </FieldLabel>
      <Input
        id={id}
        value={draft ?? value}
        maxLength={maxLength}
        autoComplete="off"
        className="h-8 text-sm"
        onFocus={(event) => {
          setDraft(value)
          event.currentTarget.select()
        }}
        onChange={(event) => {
          setDraft(event.target.value)
        }}
        onBlur={commit}
        onKeyDown={onKeyDown}
      />
    </Field>
  )
}
