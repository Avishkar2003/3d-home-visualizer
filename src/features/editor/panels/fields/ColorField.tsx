import { useEffect, useEffectEvent, useRef, useState } from 'react'
import { Check } from 'lucide-react'
import type { ColorSwatch } from '@/features/editor/materials/palettes'
import { cn } from '@/lib/utils'

interface ColorFieldProps {
  id: string
  label: string
  /** Hex colour, e.g. "#a1b2c3". */
  value: string
  swatches: readonly ColorSwatch[]
  onChange: (hex: string) => void
  /** Shows a "Reset" button (e.g. back to the catalog colour). */
  onReset?: () => void
  disabled?: boolean
  /** Why the field is disabled. */
  hint?: string
}

/**
 * Colour picker: preset swatches (a radio group) plus a custom colour input.
 * The custom input commits once when the system picker closes (one undo step),
 * not on every intermediate colour.
 */
export function ColorField({
  id,
  label,
  value,
  swatches,
  onChange,
  onReset,
  disabled = false,
  hint,
}: ColorFieldProps) {
  const inputRef = useRef<HTMLInputElement>(null)
  const [draft, setDraft] = useState<string | null>(null)
  const current = (draft ?? value).toLowerCase()
  const isPreset = swatches.some((s) => s.value.toLowerCase() === current)

  const commit = useEffectEvent((hex: string) => {
    setDraft(null)
    if (hex.toLowerCase() !== value.toLowerCase()) onChange(hex)
  })
  useEffect(() => {
    const input = inputRef.current
    if (!input) return
    const onNativeChange = () => {
      commit(input.value)
    }
    input.addEventListener('change', onNativeChange)
    return () => {
      input.removeEventListener('change', onNativeChange)
    }
  }, [])

  return (
    <div className={cn('space-y-1.5', disabled && 'opacity-60')}>
      <div className="flex items-center justify-between gap-2">
        <span id={`${id}-label`} className="text-xs text-muted-foreground">
          {label}
        </span>
        {onReset && !disabled ? (
          <button
            type="button"
            onClick={onReset}
            className="rounded text-xs text-muted-foreground underline-offset-2 outline-none hover:text-foreground hover:underline focus-visible:ring-2 focus-visible:ring-ring/50"
          >
            Reset
          </button>
        ) : null}
      </div>
      <div
        role="radiogroup"
        aria-labelledby={`${id}-label`}
        aria-disabled={disabled || undefined}
        className="grid grid-cols-8 gap-1.5"
      >
        {swatches.map((swatch) => {
          const checked = swatch.value.toLowerCase() === current
          return (
            <button
              key={swatch.value}
              type="button"
              role="radio"
              aria-checked={checked}
              aria-label={swatch.name}
              title={swatch.name}
              disabled={disabled}
              onClick={() => {
                if (!checked) onChange(swatch.value)
              }}
              className={cn(
                'relative grid aspect-square place-items-center rounded-md border border-black/20 outline-none focus-visible:ring-3 focus-visible:ring-ring/60 disabled:cursor-not-allowed',
                checked && 'ring-2 ring-primary ring-offset-1 ring-offset-card',
              )}
              style={{ backgroundColor: swatch.value }}
            >
              {checked ? (
                <Check className="size-3 text-white mix-blend-difference" aria-hidden="true" />
              ) : null}
            </button>
          )
        })}
      </div>
      <label
        htmlFor={id}
        className={cn(
          'flex h-8 items-center gap-2 rounded-md border bg-background px-2 text-xs',
          !isPreset && 'ring-2 ring-primary',
          disabled ? 'cursor-not-allowed' : 'cursor-pointer',
        )}
      >
        <input
          ref={inputRef}
          id={id}
          type="color"
          value={current}
          disabled={disabled}
          onChange={(event) => {
            setDraft(event.target.value)
          }}
          className="size-5 cursor-[inherit] rounded border-0 bg-transparent p-0"
        />
        <span className="text-muted-foreground">Custom</span>
        <span className="ml-auto font-mono uppercase">{current}</span>
      </label>
      {hint ? <p className="text-xs text-muted-foreground">{hint}</p> : null}
    </div>
  )
}
