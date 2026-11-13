import { APP_NAME } from '@/lib/constants'
import { cn } from '@/lib/utils'

interface LogoMarkProps {
  className?: string
}

/** Square app mark: a minimal floor plan (two rooms and a door gap). */
export function LogoMark({ className }: LogoMarkProps) {
  return (
    <svg viewBox="0 0 32 32" fill="none" aria-hidden="true" className={cn('size-7', className)}>
      <rect width="32" height="32" rx="8" className="fill-primary" />
      <path
        d="M8.5 8.5h15v15h-7M8.5 8.5v15h3M16 8.5v6.5"
        className="stroke-primary-foreground"
        strokeWidth="2.5"
        strokeLinecap="square"
      />
    </svg>
  )
}

interface LogoProps {
  className?: string
  markClassName?: string
}

export function Logo({ className, markClassName }: LogoProps) {
  return (
    <span className={cn('inline-flex items-center gap-2', className)}>
      <LogoMark className={markClassName} />
      <span className="font-heading text-base font-semibold tracking-tight">{APP_NAME}</span>
    </span>
  )
}
