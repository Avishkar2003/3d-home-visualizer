import { cn } from '@/lib/utils'

interface SegmentedControlProps<T extends string> {
  id: string
  label: string
  value: T
  options: readonly { value: T; label: string }[]
  onChange: (value: T) => void
  /** Visually hide the label (it stays available to screen readers). */
  hideLabel?: boolean
}

/** A small radio group styled as segmented buttons. */
export function SegmentedControl<T extends string>({
  id,
  label,
  value,
  options,
  onChange,
  hideLabel = false,
}: SegmentedControlProps<T>) {
  return (
    <div className="space-y-1.5">
      <span
        id={`${id}-label`}
        className={cn('text-xs text-muted-foreground', hideLabel && 'sr-only')}
      >
        {label}
      </span>
      <div
        role="radiogroup"
        aria-labelledby={`${id}-label`}
        className="grid auto-cols-fr grid-flow-col rounded-lg bg-muted p-0.5"
      >
        {options.map((option) => (
          <button
            key={option.value}
            type="button"
            role="radio"
            aria-checked={value === option.value}
            onClick={() => {
              if (value !== option.value) onChange(option.value)
            }}
            className={cn(
              'rounded-md px-2 py-1 text-xs font-medium transition-colors outline-none focus-visible:ring-3 focus-visible:ring-ring/50',
              value === option.value
                ? 'bg-background text-foreground shadow-sm'
                : 'text-muted-foreground hover:text-foreground',
            )}
          >
            {option.label}
          </button>
        ))}
      </div>
    </div>
  )
}
