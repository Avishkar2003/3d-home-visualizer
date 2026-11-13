import {
  ArrowLeft,
  Calculator,
  Camera,
  ChevronDown,
  Download,
  FileImage,
  ImageUp,
  Redo2,
  Share2,
  Undo2,
} from 'lucide-react'
import { Link } from 'react-router'
import { useShallow } from 'zustand/react/shallow'
import { paths } from '@/app/paths'
import { LogoMark } from '@/components/brand/Logo'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { Kbd } from '@/components/ui/kbd'
import { Separator } from '@/components/ui/separator'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { comingSoon } from '@/features/editor/comingSoon'
import { FloorSwitcher } from '@/features/editor/panels/FloorSwitcher'
import { SaveIndicator } from '@/features/editor/panels/SaveIndicator'
import { ToolButton } from '@/features/editor/panels/ToolButton'
import { ViewModeSwitch } from '@/features/editor/panels/ViewModeSwitch'
import { useEditorStore, useEditorStoreApi } from '@/features/editor/store/context'
import { selectCanRedo, selectCanUndo } from '@/features/editor/store/selectors'
import { EDITOR_TOOLS } from '@/features/editor/tools'

function HistoryButton({
  label,
  shortcut,
  ariaShortcut,
  disabled,
  onClick,
  children,
}: {
  label: string
  shortcut: string
  ariaShortcut: string
  disabled: boolean
  onClick: () => void
  children: React.ReactNode
}) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        {/* Wrapper keeps the tooltip working while the button is disabled. */}
        <span className="inline-flex">
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label={label}
            aria-keyshortcuts={ariaShortcut}
            disabled={disabled}
            onClick={onClick}
          >
            {children}
          </Button>
        </span>
      </TooltipTrigger>
      <TooltipContent side="bottom" sideOffset={6}>
        {label}
        <Kbd>{shortcut}</Kbd>
      </TooltipContent>
    </Tooltip>
  )
}

export function EditorToolbar() {
  const api = useEditorStoreApi()
  const { tool, title, viewMode } = useEditorStore(
    useShallow((s) => ({ tool: s.tool, title: s.title, viewMode: s.viewMode })),
  )
  const canUndo = useEditorStore(selectCanUndo)
  const canRedo = useEditorStore(selectCanRedo)

  return (
    <header className="grid h-12 grid-cols-[1fr_auto_1fr] items-center gap-2 border-b bg-card px-2">
      {/* Left: navigation + project identity */}
      <div className="flex min-w-0 items-center gap-2">
        <Tooltip>
          <TooltipTrigger asChild>
            <Button variant="ghost" size="icon-sm" asChild>
              <Link to={paths.dashboard} aria-label="Back to projects">
                <ArrowLeft />
              </Link>
            </Button>
          </TooltipTrigger>
          <TooltipContent side="bottom" sideOffset={6}>
            Back to projects
          </TooltipContent>
        </Tooltip>
        <LogoMark className="size-6 shrink-0" />
        <div className="min-w-0 leading-tight">
          <h1 className="truncate text-sm font-medium" title={title}>
            {title}
          </h1>
          <SaveIndicator />
        </div>
        <FloorSwitcher />
      </div>

      {/* Center: drawing tools + history */}
      <div className="flex items-center gap-1">
        <div role="toolbar" aria-label="Drawing tools" className="flex items-center gap-0.5">
          {EDITOR_TOOLS.map((item) => (
            <ToolButton
              key={item.id}
              tool={item}
              active={viewMode === '2d' && tool === item.id}
              onSelect={() => {
                // Drawing happens on the plan: picking a tool returns to 2D.
                api.getState().setViewMode('2d')
                api.getState().setTool(item.id)
              }}
            />
          ))}
        </div>
        <Separator orientation="vertical" className="mx-1 h-5!" />
        <HistoryButton
          label="Undo"
          shortcut="Ctrl Z"
          ariaShortcut="Control+Z"
          disabled={!canUndo}
          onClick={() => {
            api.getState().undo()
          }}
        >
          <Undo2 />
        </HistoryButton>
        <HistoryButton
          label="Redo"
          shortcut="Ctrl Y"
          ariaShortcut="Control+Y"
          disabled={!canRedo}
          onClick={() => {
            api.getState().redo()
          }}
        >
          <Redo2 />
        </HistoryButton>
      </div>

      {/* Right: view mode, export/share */}
      <div className="flex items-center justify-end gap-2">
        <ViewModeSwitch />
        <Tooltip>
          <TooltipTrigger asChild>
            <Button
              variant="ghost"
              size="sm"
              aria-label="Import"
              onClick={() => {
                api.getState().openDialog('import')
              }}
            >
              <ImageUp data-icon="inline-start" />
              <span className="hidden xl:inline">Import</span>
            </Button>
          </TooltipTrigger>
          <TooltipContent side="bottom" sideOffset={6}>
            Import a floor plan image
          </TooltipContent>
        </Tooltip>
        <Tooltip>
          <TooltipTrigger asChild>
            <Button
              variant="ghost"
              size="sm"
              aria-label="Cost estimate"
              onClick={() => {
                api.getState().openDialog('costs')
              }}
            >
              <Calculator data-icon="inline-start" />
              <span className="hidden xl:inline">Cost</span>
            </Button>
          </TooltipTrigger>
          <TooltipContent side="bottom" sideOffset={6}>
            Cost estimate
          </TooltipContent>
        </Tooltip>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="ghost" size="sm">
              <Download data-icon="inline-start" />
              Export
              <ChevronDown data-icon="inline-end" />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-56">
            <DropdownMenuItem
              onSelect={() => {
                api.getState().openDialog('export')
              }}
            >
              <FileImage />
              Plan as PNG or PDF…
            </DropdownMenuItem>
            <DropdownMenuItem
              onSelect={() => {
                api.getState().openDialog('snapshot')
              }}
            >
              <Camera />
              3D snapshot…
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
        <Button
          size="sm"
          onClick={() => {
            comingSoon('Sharing', 4)
          }}
        >
          <Share2 data-icon="inline-start" />
          Share
        </Button>
      </div>
    </header>
  )
}
