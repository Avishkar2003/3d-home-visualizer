import { useState, type SyntheticEvent } from 'react'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Field, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { LIMITS } from '@/features/editor/constants'
import { useEditorStore, useEditorStoreApi } from '@/features/editor/store/context'
import { formatArea } from '@/features/editor/utils/units'
import type { Room } from '@/types/project'

const SUGGESTIONS = [
  'Living room',
  'Kitchen',
  'Bedroom',
  'Bathroom',
  'Dining room',
  'Office',
  'Hallway',
  'Closet',
] as const

/** Opened by the Room label tool or by double-clicking a room. */
export function RoomNameDialog() {
  const api = useEditorStoreApi()
  const room = useEditorStore((s) => s.data.rooms.find((r) => r.id === s.renamingRoomId) ?? null)
  const unit = useEditorStore((s) => s.data.unit)
  const open = useEditorStore((s) => s.renamingRoomId !== null)

  const close = () => {
    api.getState().closeRoomDialog()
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
          <DialogTitle>Name this room</DialogTitle>
          <DialogDescription>
            {room ? `Floor area ${formatArea(room.area, unit)}` : 'Room'}
          </DialogDescription>
        </DialogHeader>
        {room ? <RoomNameForm key={room.id} room={room} onDone={close} /> : null}
      </DialogContent>
    </Dialog>
  )
}

function RoomNameForm({ room, onDone }: { room: Room; onDone: () => void }) {
  const api = useEditorStoreApi()
  const [name, setName] = useState(room.label)
  const trimmed = name.trim()

  const submit = (event: SyntheticEvent) => {
    event.preventDefault()
    if (!trimmed) return
    api.getState().renameRoom(room.id, trimmed)
    onDone()
  }

  return (
    <form onSubmit={submit} className="space-y-4">
      <Field>
        <FieldLabel htmlFor="room-name-input">Room name</FieldLabel>
        <Input
          id="room-name-input"
          value={name}
          maxLength={LIMITS.roomLabel.max}
          autoComplete="off"
          onFocus={(event) => {
            event.currentTarget.select()
          }}
          onChange={(event) => {
            setName(event.target.value)
          }}
        />
      </Field>
      <div className="flex flex-wrap gap-1.5" aria-label="Suggestions">
        {SUGGESTIONS.map((suggestion) => (
          <Button
            key={suggestion}
            type="button"
            variant="outline"
            size="xs"
            onClick={() => {
              setName(suggestion)
            }}
          >
            {suggestion}
          </Button>
        ))}
      </div>
      <DialogFooter>
        <Button type="button" variant="outline" onClick={onDone}>
          Cancel
        </Button>
        <Button type="submit" disabled={!trimmed}>
          Save
        </Button>
      </DialogFooter>
    </form>
  )
}
