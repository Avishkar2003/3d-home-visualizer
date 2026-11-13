import type { ReactNode } from 'react'
import type { LucideIcon } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { cn } from '@/lib/utils'

interface PhasePlaceholderProps {
  icon: LucideIcon
  title: string
  description: ReactNode
  /** Delivery phase in which this screen becomes functional. */
  phase: number
  headingLevel?: 'h1' | 'h2'
  className?: string
  children?: ReactNode
}

/** Empty state for routes whose real UI ships in a later delivery phase. */
export function PhasePlaceholder({
  icon: Icon,
  title,
  description,
  phase,
  headingLevel: Heading = 'h1',
  className,
  children,
}: PhasePlaceholderProps) {
  return (
    <section
      className={cn(
        'mx-auto flex max-w-md flex-col items-center px-4 py-16 text-center',
        className,
      )}
    >
      <div className="mb-4 flex size-12 items-center justify-center rounded-xl bg-accent text-accent-foreground">
        <Icon className="size-6" aria-hidden="true" />
      </div>
      <Badge variant="secondary" className="mb-3">
        Coming in Phase {phase}
      </Badge>
      <Heading className="font-heading text-2xl font-semibold tracking-tight">{title}</Heading>
      <p className="mt-2 text-sm text-pretty text-muted-foreground">{description}</p>
      {children ? <div className="mt-6 flex flex-wrap justify-center gap-2">{children}</div> : null}
    </section>
  )
}
