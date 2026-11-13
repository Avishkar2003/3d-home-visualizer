import { useState, type SyntheticEvent } from 'react'
import { ChevronDown, Copy, Layers, Pencil, Plus, Trash2 } from 'lucide-react'
import { useShallow } from 'zustand/react/shallow'
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuShortcut,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { Field, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { useEditorStore, useEditorStoreApi } from '@/features/editor/store/context'
import { FLOOR_NAME_MAX_LENGTH } from '@/lib/projects/schema'
import type { Floor } from '@/types/project'

function RenameFloorForm({ floor, onDone }: { floor: Floor; onDone: () => void }) {
  const api = useEditorStoreApi()
  const [name, setName] = useState(floor.name)
  const submit = (event: SyntheticEvent) => {
    event.preventDefault()
    if (!name.trim()) return
    api.getState().renameFloor(floor.id, name)
    onDone()
  }
  return (
    <form onSubmit={submit} className="space-y-4">
      <Field>
        <FieldLabel htmlFor="floor-name-input">Floor name</FieldLabel>
        <Input
          id="floor-name-input"
          value={name}
          maxLength={FLOOR_NAME_MAX_LENGTH}
          autoComplete="off"
          autoFocus
          onFocus={(event) => {
            event.currentTarget.select()
          }}
          onChange={(event) => {
            setName(event.target.value)
          }}
        />
      </Field>
      <DialogFooter>
        <Button type="button" variant="outline" onClick={onDone}>
          Cancel
        </Button>
        <Button type="submit" disabled={!name.trim()}>
          Save
        </Button>
      </DialogFooter>
    </form>
  )
}

/**
 * Picks the floor being edited, and adds, copies, renames or deletes floors.
 * Floors are listed top floor first, like a building section.
 */
export function FloorSwitcher() {
  const api = useEditorStoreApi()
  const { floors, floorId } = useEditorStore(
    useShallow((s) => ({ floors: s.document.floors, floorId: s.floorId })),
  )
  const [dialog, setDialog] = useState<'rename' | 'delete' | null>(null)
  const active = floors.find((f) => f.id === floorId) ?? floors[0]
  if (!active) return null
  const close = () => {
    setDialog(null)
  }

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button
            variant="outline"
            size="sm"
            className="max-w-44"
            aria-label={`Floor: ${active.name}`}
          >
            <Layers data-icon="inline-start" />
            <span className="truncate">{active.name}</span>
            <ChevronDown data-icon="inline-end" />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="start" className="w-60">
          <DropdownMenuLabel>Floors</DropdownMenuLabel>
          <DropdownMenuRadioGroup
            value={floorId}
            onValueChange={(id) => {
              api.getState().setActiveFloor(id)
            }}
          >
            {[...floors].reverse().map((floor) => (
              <DropdownMenuRadioItem key={floor.id} value={floor.id}>
                <span className="truncate">{floor.name}</span>
              </DropdownMenuRadioItem>
            ))}
          </DropdownMenuRadioGroup>
          <DropdownMenuSeparator />
          <DropdownMenuItem
            onSelect={() => {
              api.getState().addFloor()
            }}
          >
            <Plus />
            Add floor on top
          </DropdownMenuItem>
          <DropdownMenuItem
            onSelect={() => {
              api.getState().duplicateFloor()
            }}
          >
            <Copy />
            Copy this floor on top
          </DropdownMenuItem>
          <DropdownMenuItem
            onSelect={() => {
              setDialog('rename')
            }}
          >
            <Pencil />
            Rename floor…
          </DropdownMenuItem>
          <DropdownMenuItem
            variant="destructive"
            disabled={floors.length <= 1}
            onSelect={() => {
              setDialog('delete')
            }}
          >
            <Trash2 />
            Delete floor…
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuLabel className="flex items-center justify-between font-normal text-muted-foreground">
            Floor up / down
            <DropdownMenuShortcut>PgUp PgDn</DropdownMenuShortcut>
          </DropdownMenuLabel>
        </DropdownMenuContent>
      </DropdownMenu>

      <Dialog
        open={dialog === 'rename'}
        onOpenChange={(open) => {
          if (!open) close()
        }}
      >
        <DialogContent className="sm:max-w-sm">
          <DialogHeader>
            <DialogTitle>Rename floor</DialogTitle>
            <DialogDescription>Shown in the floor list and on exported plans.</DialogDescription>
          </DialogHeader>
          {dialog === 'rename' ? <RenameFloorForm floor={active} onDone={close} /> : null}
        </DialogContent>
      </Dialog>

      <AlertDialog
        open={dialog === 'delete'}
        onOpenChange={(open) => {
          if (!open) close()
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete {active.name}?</AlertDialogTitle>
            <AlertDialogDescription>
              Its walls, rooms, doors, windows and furniture are deleted too. You can undo this.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              variant="destructive"
              onClick={() => {
                api.getState().deleteFloor(active.id)
              }}
            >
              Delete floor
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  )
}
