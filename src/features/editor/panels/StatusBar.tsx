import { Grid3x3, Magnet, Maximize2, Minus, Plus } from 'lucide-react'
import { useShallow } from 'zustand/react/shallow'
import { Button } from '@/components/ui/button'
import { Separator } from '@/components/ui/separator'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { BASE_SCALE, ZOOM_STEP } from '@/features/editor/constants'
import { useEditorStore, useEditorStoreApi } from '@/features/editor/store/context'
import { formatArea, GRID_OPTIONS } from '@/features/editor/utils/units'
import { cn } from '@/lib/utils'
import type { Unit } from '@/types/project'

function IconToggle({
  label,
  pressed,
  onToggle,
  children,
}: {
  label: string
  pressed: boolean
  onToggle: () => void
  children: React.ReactNode
}) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Button
          variant="ghost"
          size="icon-xs"
          aria-label={label}
          aria-pressed={pressed}
          onClick={onToggle}
          className="text-muted-foreground aria-pressed:bg-primary/15 aria-pressed:text-primary"
        >
          {children}
        </Button>
      </TooltipTrigger>
      <TooltipContent side="top">{label}</TooltipContent>
    </Tooltip>
  )
}

const UNITS: readonly { value: Unit; label: string }[] = [
  { value: 'm', label: 'm' },
  { value: 'ft', label: 'ft' },
]

export function StatusBar() {
  const api = useEditorStoreApi()
  const { scale, settings, unit, walls, rooms, area } = useEditorStore(
    useShallow((s) => ({
      scale: s.viewport.scale,
      settings: s.settings,
      unit: s.data.unit,
      walls: s.data.walls.length,
      rooms: s.data.rooms.length,
      area: s.data.rooms.reduce((sum, room) => sum + room.area, 0),
    })),
  )
  const zoomPercent = Math.round((scale / BASE_SCALE) * 100)
  const gridOptions = GRID_OPTIONS[unit]
  const gridValue =
    gridOptions.find((option) => Math.abs(option.size - settings.gridSize) < 1e-9)?.size ??
    settings.gridSize

  return (
    <footer
      aria-label="Editor status"
      className="flex h-9 items-center gap-3 border-t bg-card px-2 text-xs text-muted-foreground"
    >
      <div className="flex items-center gap-0.5">
        <Button
          variant="ghost"
          size="icon-xs"
          aria-label="Zoom out"
          onClick={() => {
            api.getState().zoomBy(1 / ZOOM_STEP)
          }}
        >
          <Minus />
        </Button>
        <span className="w-11 text-center text-foreground tabular-nums" aria-label="Zoom level">
          {zoomPercent}%
        </span>
        <Button
          variant="ghost"
          size="icon-xs"
          aria-label="Zoom in"
          onClick={() => {
            api.getState().zoomBy(ZOOM_STEP)
          }}
        >
          <Plus />
        </Button>
        <Tooltip>
          <TooltipTrigger asChild>
            <Button
              variant="ghost"
              size="icon-xs"
              aria-label="Fit plan to screen"
              aria-keyshortcuts="0"
              onClick={() => {
                api.getState().fitView()
              }}
            >
              <Maximize2 />
            </Button>
          </TooltipTrigger>
          <TooltipContent side="top">Fit to screen (0)</TooltipContent>
        </Tooltip>
      </div>

      <Separator orientation="vertical" className="h-4!" />

      <label className="flex items-center gap-1.5">
        Grid
        <select
          value={gridValue}
          onChange={(event) => {
            api.getState().setSettings({ gridSize: Number(event.target.value) })
          }}
          className="h-6 rounded-md border bg-background px-1 text-xs text-foreground outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
        >
          {gridOptions.map((option) => (
            <option key={option.label} value={option.size}>
              {option.label}
            </option>
          ))}
        </select>
      </label>
      <div className="flex items-center gap-0.5">
        <IconToggle
          label="Snap to grid"
          pressed={settings.snapToGrid}
          onToggle={() => {
            api.getState().setSettings({ snapToGrid: !settings.snapToGrid })
          }}
        >
          <Magnet />
        </IconToggle>
        <IconToggle
          label="Show grid"
          pressed={settings.showGrid}
          onToggle={() => {
            api.getState().setSettings({ showGrid: !settings.showGrid })
          }}
        >
          <Grid3x3 />
        </IconToggle>
      </div>

      <Separator orientation="vertical" className="h-4!" />

      <div role="radiogroup" aria-label="Units" className="flex rounded-md bg-muted p-0.5">
        {UNITS.map((option) => (
          <button
            key={option.value}
            type="button"
            role="radio"
            aria-checked={unit === option.value}
            onClick={() => {
              api.getState().setUnit(option.value)
            }}
            className={cn(
              'rounded px-2 py-0.5 text-xs font-medium outline-none focus-visible:ring-3 focus-visible:ring-ring/50',
              unit === option.value
                ? 'bg-background text-foreground shadow-sm'
                : 'hover:text-foreground',
            )}
          >
            {option.label}
          </button>
        ))}
      </div>

      <span className="ml-auto tabular-nums">
        {walls} {walls === 1 ? 'wall' : 'walls'} · {rooms} {rooms === 1 ? 'room' : 'rooms'} ·{' '}
        {formatArea(area, unit)}
      </span>
    </footer>
  )
}
