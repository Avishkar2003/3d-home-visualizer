import { Component, useRef, useState, type ReactNode } from 'react'
import { Canvas } from '@react-three/fiber'
import { Building2, Camera, Maximize, Moon, MousePointer2, Sun, TriangleAlert } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { useEditorStore, useEditorStoreApi } from '@/features/editor/store/context'
import { Scene } from '@/features/editor/view3d/Scene'

/** Shown instead of the canvas when WebGL can't start. */
class WebGLBoundary extends Component<
  { onBack: () => void; children: ReactNode },
  { failed: boolean }
> {
  override state = { failed: false }

  static getDerivedStateFromError(): { failed: boolean } {
    return { failed: true }
  }

  override componentDidCatch(error: unknown) {
    console.error('3D view failed to start', error)
  }

  override render() {
    if (!this.state.failed) return this.props.children
    return (
      <div className="flex h-full flex-col items-center justify-center gap-3 p-6 text-center">
        <TriangleAlert className="size-8 text-amber-400" aria-hidden="true" />
        <div className="space-y-1">
          <p className="font-medium">The 3D view couldn’t start</p>
          <p className="max-w-sm text-sm text-muted-foreground">
            Your browser or graphics driver doesn’t support WebGL, or it’s turned off. Your plan is
            safe; you can keep working in 2D.
          </p>
        </div>
        <Button variant="outline" size="sm" onClick={this.props.onBack}>
          Back to 2D
        </Button>
      </div>
    )
  }
}

function OverlayButton({
  label,
  onClick,
  children,
  pressed,
}: {
  label: string
  onClick: () => void
  children: ReactNode
  pressed?: boolean
}) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Button
          variant={pressed ? 'secondary' : 'ghost'}
          size="icon-sm"
          aria-label={label}
          aria-pressed={pressed}
          onClick={onClick}
        >
          {children}
        </Button>
      </TooltipTrigger>
      <TooltipContent side="bottom" sideOffset={6}>
        {label}
      </TooltipContent>
    </Tooltip>
  )
}

interface WalkOverlayProps {
  walking: boolean
  locked: boolean
  onStart: () => void
}

function WalkOverlay({ walking, locked, onStart }: WalkOverlayProps) {
  if (!walking) {
    return (
      <div className="absolute inset-0 grid place-items-center bg-black/30 p-4">
        <div className="max-w-sm space-y-3 rounded-xl border bg-card/95 p-5 text-center shadow-lg">
          <p className="font-medium">Walkthrough</p>
          <p className="text-sm text-muted-foreground">
            Move with <kbd className="font-mono">W A S D</kbd> or the arrow keys, look around with
            the mouse, hold <kbd className="font-mono">Shift</kbd> to run. Press{' '}
            <kbd className="font-mono">Esc</kbd> to free the mouse.
          </p>
          <Button autoFocus onClick={onStart}>
            <MousePointer2 data-icon="inline-start" />
            Start walking
          </Button>
        </div>
      </div>
    )
  }
  return (
    <>
      <div
        className="pointer-events-none absolute top-1/2 left-1/2 size-1.5 -translate-1/2 rounded-full bg-white/80 ring-2 ring-black/40"
        aria-hidden="true"
      />
      <p className="pointer-events-none absolute bottom-3 left-1/2 -translate-x-1/2 rounded-md bg-black/60 px-2 py-1 text-xs text-white">
        {locked ? 'Esc to free the mouse' : 'Drag to look around · W A S D to move'}
      </p>
    </>
  )
}

/**
 * The 3D and walkthrough views (lazy-loaded with three.js). Renders on demand
 * in orbit mode, so an idle 3D view costs no GPU time.
 */
export default function View3D() {
  const api = useEditorStoreApi()
  const viewMode = useEditorStore((state) => state.viewMode)
  const timeOfDay = useEditorStore((state) => state.settings.timeOfDay)
  const upperFloors = useEditorStore((state) => state.settings.upperFloors)
  const multiFloor = useEditorStore((state) => state.document.floors.length > 1)
  const [resetKey, setResetKey] = useState(0)
  const [locked, setLocked] = useState(false)
  const [walking, setWalking] = useState(false)
  const lockRequestRef = useRef<(() => void) | null>(null)
  const pointerDown = useRef<{ x: number; y: number } | null>(null)
  const walk = viewMode === 'walk'
  const night = timeOfDay === 'night'

  return (
    <section
      aria-label={walk ? 'Walkthrough view' : '3D view'}
      className="absolute inset-0"
      onPointerDown={(event) => {
        pointerDown.current = { x: event.clientX, y: event.clientY }
      }}
    >
      <WebGLBoundary
        onBack={() => {
          api.getState().setViewMode('2d')
        }}
      >
        <Canvas
          shadows
          dpr={[1, 2]}
          frameloop={walk ? 'always' : 'demand'}
          camera={{ fov: 45, near: 0.05, far: 2000, position: [8, 8, 8] }}
          gl={{ antialias: true }}
          onPointerMissed={(event) => {
            const start = pointerDown.current
            if (walk || !start) return
            if (Math.hypot(event.clientX - start.x, event.clientY - start.y) < 5) {
              api.getState().clearSelection()
            }
          }}
        >
          <Scene
            resetKey={resetKey}
            lockRequestRef={lockRequestRef}
            onLockChange={(isLocked) => {
              setLocked(isLocked)
              // Esc releases the mouse: show the instructions again.
              if (!isLocked) setWalking(false)
            }}
          />
        </Canvas>
      </WebGLBoundary>

      <div
        role="toolbar"
        aria-label="3D view controls"
        className="absolute top-3 left-3 flex items-center gap-0.5 rounded-lg border bg-card/90 p-1 shadow-sm backdrop-blur"
      >
        <OverlayButton
          label="Daylight"
          pressed={!night}
          onClick={() => {
            api.getState().setSettings({ timeOfDay: 'day' })
          }}
        >
          <Sun />
        </OverlayButton>
        <OverlayButton
          label="Night"
          pressed={night}
          onClick={() => {
            api.getState().setSettings({ timeOfDay: 'night' })
          }}
        >
          <Moon />
        </OverlayButton>
        {!walk && multiFloor ? (
          <OverlayButton
            label="Show floors above"
            pressed={upperFloors}
            onClick={() => {
              api.getState().setSettings({ upperFloors: !upperFloors })
            }}
          >
            <Building2 />
          </OverlayButton>
        ) : null}
        {!walk ? (
          <OverlayButton
            label="Reset view"
            onClick={() => {
              setResetKey((key) => key + 1)
            }}
          >
            <Maximize />
          </OverlayButton>
        ) : null}
        <OverlayButton
          label="3D snapshot"
          onClick={() => {
            api.getState().openDialog('snapshot')
          }}
        >
          <Camera />
        </OverlayButton>
      </div>

      {walk ? (
        <WalkOverlay
          walking={walking}
          locked={locked}
          onStart={() => {
            setWalking(true)
            lockRequestRef.current?.()
          }}
        />
      ) : null}
      {!walk ? (
        <p className="pointer-events-none absolute bottom-3 left-3 rounded-md bg-black/50 px-2 py-1 text-xs text-white/90">
          Drag to orbit · right-drag to pan · scroll to zoom · click to select
        </p>
      ) : null}
    </section>
  )
}
