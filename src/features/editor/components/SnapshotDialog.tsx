import { useState } from 'react'
import { Download, LoaderCircle } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { SegmentedControl } from '@/features/editor/panels/fields/SegmentedControl'
import { useEditorStore, useEditorStoreApi } from '@/features/editor/store/context'
import { downloadBlob, fileSlug } from '@/lib/download'

const SNAPSHOT_SIZES = [
  { value: 'hd', label: 'Full HD', width: 1920, height: 1080 },
  { value: 'qhd', label: 'QHD', width: 2560, height: 1440 },
  { value: 'uhd', label: '4K', width: 3840, height: 2160 },
] as const

type SnapshotSize = (typeof SNAPSHOT_SIZES)[number]['value']

function SnapshotForm({ onDone }: { onDone: () => void }) {
  const api = useEditorStoreApi()
  const ready = useEditorStore((s) => s.snapshotter !== null)
  const [size, setSize] = useState<SnapshotSize>('uhd')
  const [busy, setBusy] = useState(false)
  const selected = SNAPSHOT_SIZES.find((s) => s.value === size) ?? SNAPSHOT_SIZES[0]

  const download = async () => {
    const { snapshotter, title } = api.getState()
    if (!snapshotter) return
    setBusy(true)
    try {
      const blob = await snapshotter({ width: selected.width, height: selected.height })
      const filename = `${fileSlug(title)}-3d-${selected.width}x${selected.height}.png`
      downloadBlob(blob, filename)
      toast.success(`Saved ${filename}`)
      onDone()
    } catch (error) {
      toast.error('Couldn’t take the snapshot', {
        description: error instanceof Error ? error.message : 'Please try again.',
      })
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="space-y-4">
      <SegmentedControl
        id="snapshot-size"
        label="Size"
        value={size}
        options={SNAPSHOT_SIZES.map((s) => ({ value: s.value, label: s.label }))}
        onChange={setSize}
      />
      <p className="text-xs text-muted-foreground">
        {selected.width} × {selected.height} px, from the current camera angle. Orbit or walk to the
        view you want first.
      </p>
      <DialogFooter>
        <Button type="button" variant="outline" onClick={onDone}>
          Cancel
        </Button>
        <Button type="button" disabled={!ready || busy} onClick={() => void download()}>
          {busy || !ready ? (
            <LoaderCircle className="animate-spin" data-icon="inline-start" />
          ) : (
            <Download data-icon="inline-start" />
          )}
          {!ready ? 'Preparing 3D view…' : busy ? 'Rendering…' : 'Download PNG'}
        </Button>
      </DialogFooter>
    </div>
  )
}

/** 3D snapshot export (PNG up to 4K), rendered from the 3D view's camera. */
export function SnapshotDialog() {
  const api = useEditorStoreApi()
  const open = useEditorStore((s) => s.dialog === 'snapshot')
  const close = () => {
    api.getState().closeDialog()
  }
  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next) close()
      }}
    >
      <DialogContent className="sm:max-w-sm">
        <DialogHeader>
          <DialogTitle>3D snapshot</DialogTitle>
          <DialogDescription>Save the 3D view as a high-resolution image.</DialogDescription>
        </DialogHeader>
        {open ? <SnapshotForm onDone={close} /> : null}
      </DialogContent>
    </Dialog>
  )
}
