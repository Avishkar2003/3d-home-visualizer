import { Button } from '@/components/ui/button'
import { Kbd } from '@/components/ui/kbd'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import type { EditorToolDefinition } from '@/features/editor/tools'

interface ToolButtonProps {
  tool: EditorToolDefinition
  active: boolean
  onSelect: () => void
}

export function ToolButton({ tool, active, onSelect }: ToolButtonProps) {
  const Icon = tool.icon

  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Button
          variant="ghost"
          size="icon-sm"
          aria-label={tool.label}
          aria-keyshortcuts={tool.shortcut}
          aria-pressed={active}
          onClick={onSelect}
          className="aria-pressed:bg-primary/15 aria-pressed:text-primary"
        >
          <Icon />
        </Button>
      </TooltipTrigger>
      <TooltipContent side="bottom" sideOffset={6}>
        {tool.label}
        <Kbd>{tool.shortcut}</Kbd>
      </TooltipContent>
    </Tooltip>
  )
}
