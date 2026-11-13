import type { LucideIcon } from 'lucide-react'

interface PanelHeaderProps {
  icon: LucideIcon
  title: string
  id?: string
}

export function PanelHeader({ icon: Icon, title, id }: PanelHeaderProps) {
  return (
    <div className="flex h-10 shrink-0 items-center gap-2 border-b px-3">
      <Icon className="size-4 text-muted-foreground" aria-hidden="true" />
      <h2 id={id} className="text-sm font-medium">
        {title}
      </h2>
    </div>
  )
}
