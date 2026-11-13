import { lazy, Suspense } from 'react'
import { LoaderCircle } from 'lucide-react'
import { PlanCanvas } from '@/features/editor/canvas2d/PlanCanvas'
import { CanvasHint } from '@/features/editor/components/CanvasHint'
import { CostDialog } from '@/features/editor/components/CostDialog'
import { ExportDialog } from '@/features/editor/components/ExportDialog'
import { HomeSizeDialog } from '@/features/editor/components/HomeSizeDialog'
import { ImportPlanDialog } from '@/features/editor/components/ImportPlanDialog'
import { RoomNameDialog } from '@/features/editor/components/RoomNameDialog'
import { SnapshotDialog } from '@/features/editor/components/SnapshotDialog'
import { useAutoSave } from '@/features/editor/hooks/useAutoSave'
import { useBoundaryNotice } from '@/features/editor/hooks/useBoundaryNotice'
import { useEditorShortcuts } from '@/features/editor/hooks/useEditorShortcuts'
import { EditorToolbar } from '@/features/editor/panels/EditorToolbar'
import { LibraryPanel } from '@/features/editor/panels/LibraryPanel'
import { PropertiesPanel } from '@/features/editor/panels/PropertiesPanel'
import { StatusBar } from '@/features/editor/panels/StatusBar'
import { useEditorStore, useEditorStoreApi } from '@/features/editor/store/context'

/** three.js and the 3D scene load only when the 3D view is first opened. */
const View3D = lazy(() => import('@/features/editor/view3d/View3D'))

function Loading3D() {
  return (
    <div className="flex h-full items-center justify-center gap-2 text-sm text-muted-foreground">
      <LoaderCircle className="size-4 animate-spin" aria-hidden="true" />
      Loading 3D view…
    </div>
  )
}

/**
 * Editor frame: top toolbar, left library, center canvas (2D plan or 3D view),
 * right properties, bottom status bar. Fills the viewport; panels scroll
 * independently.
 */
export function EditorShell() {
  const api = useEditorStoreApi()
  useAutoSave(api)
  useEditorShortcuts(api)
  useBoundaryNotice(api)
  const viewMode = useEditorStore((s) => s.viewMode)

  return (
    <div className="grid h-svh grid-rows-[auto_minmax(0,1fr)_auto] overflow-hidden bg-background text-foreground">
      <EditorToolbar />
      <div className="grid min-h-0 grid-cols-[16rem_minmax(0,1fr)_18rem]">
        <LibraryPanel />
        <main
          id="main"
          aria-label="Plan editor"
          className="relative min-w-0 overflow-hidden bg-canvas"
        >
          {viewMode === '2d' ? (
            <>
              <PlanCanvas />
              <CanvasHint />
            </>
          ) : (
            <Suspense fallback={<Loading3D />}>
              <View3D />
            </Suspense>
          )}
        </main>
        <PropertiesPanel />
      </div>
      <StatusBar />
      <RoomNameDialog />
      <ExportDialog />
      <SnapshotDialog />
      <HomeSizeDialog />
      <ImportPlanDialog />
      <CostDialog />
    </div>
  )
}
