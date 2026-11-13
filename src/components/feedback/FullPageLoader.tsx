import { LoaderCircle } from 'lucide-react'

interface FullPageLoaderProps {
  label?: string
}

export function FullPageLoader({ label = 'Loading…' }: FullPageLoaderProps) {
  return (
    <div
      role="status"
      aria-live="polite"
      className="flex min-h-svh items-center justify-center bg-background"
    >
      <LoaderCircle className="size-6 animate-spin text-muted-foreground" aria-hidden="true" />
      <span className="sr-only">{label}</span>
    </div>
  )
}
