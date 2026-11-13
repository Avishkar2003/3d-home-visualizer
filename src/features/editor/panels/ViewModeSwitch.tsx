import type { ViewMode } from '@/features/editor/store/editorStore'
import { useEditorStore, useEditorStoreApi } from '@/features/editor/store/context'
import { cn } from '@/lib/utils'

const VIEW_MODES: readonly { id: ViewMode; label: string; title: string }[] = [
  { id: '2d', label: '2D', title: '2D plan' },
  { id: '3d', label: '3D', title: '3D view' },
  { id: 'walk', label: 'Walk', title: 'First-person walkthrough' },
]

/** 2D plan / 3D orbit view / first-person walkthrough. */
export function ViewModeSwitch() {
  const api = useEditorStoreApi()
  const active = useEditorStore((s) => s.viewMode)

  return (
    <div role="group" aria-label="View mode" className="flex rounded-lg bg-muted p-0.5">
      {VIEW_MODES.map((mode) => {
        const isActive = mode.id === active
        return (
          <button
            key={mode.id}
            type="button"
            title={mode.title}
            aria-pressed={isActive}
            onClick={() => {
              api.getState().setViewMode(mode.id)
            }}
            className={cn(
              'rounded-md px-2.5 py-1 text-xs font-medium transition-colors outline-none focus-visible:ring-3 focus-visible:ring-ring/50',
              isActive
                ? 'bg-background text-foreground shadow-sm'
                : 'text-muted-foreground hover:text-foreground',
            )}
          >
            {mode.label}
          </button>
        )
      })}
    </div>
  )
}
