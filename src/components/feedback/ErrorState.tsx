import { CircleAlert, RefreshCw } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { describeStorageError } from '@/lib/storage/errors'
import { cn } from '@/lib/utils'

interface ErrorStateProps {
  error: unknown
  onRetry?: () => void
  className?: string
}

/** Inline error panel for failed loads, with an optional retry. */
export function ErrorState({ error, onRetry, className }: ErrorStateProps) {
  const { title, message, hint } = describeStorageError(error)

  return (
    <div
      role="alert"
      className={cn(
        'mx-auto flex max-w-md flex-col items-center px-4 py-16 text-center',
        className,
      )}
    >
      <div className="mb-4 flex size-12 items-center justify-center rounded-xl bg-destructive/10 text-destructive">
        <CircleAlert className="size-6" aria-hidden="true" />
      </div>
      <h2 className="font-heading text-lg font-semibold tracking-tight">{title}</h2>
      <p className="mt-1 text-sm text-pretty text-muted-foreground">{message}</p>
      {import.meta.env.DEV && hint ? (
        <p className="mt-3 rounded-md bg-muted px-3 py-2 font-mono text-xs break-words text-muted-foreground">
          {hint}
        </p>
      ) : null}
      {onRetry ? (
        <Button variant="outline" className="mt-6" onClick={onRetry}>
          <RefreshCw data-icon="inline-start" />
          Try again
        </Button>
      ) : null}
    </div>
  )
}
