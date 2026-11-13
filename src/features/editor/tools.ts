import {
  AppWindow,
  DoorOpen,
  MousePointer2,
  PenLine,
  Ruler,
  Tag,
  type LucideIcon,
} from 'lucide-react'

export interface EditorToolDefinition {
  id: string
  label: string
  /** Single-key shortcut (wired up in Phase 2). */
  shortcut: string
  icon: LucideIcon
}

/** Drawing tools shown in the editor toolbar, in display order. */
export const EDITOR_TOOLS = [
  { id: 'select', label: 'Select', shortcut: 'V', icon: MousePointer2 },
  { id: 'wall', label: 'Draw wall', shortcut: 'W', icon: PenLine },
  { id: 'door', label: 'Door', shortcut: 'D', icon: DoorOpen },
  { id: 'window', label: 'Window', shortcut: 'N', icon: AppWindow },
  { id: 'room', label: 'Room label', shortcut: 'R', icon: Tag },
  { id: 'measure', label: 'Measure', shortcut: 'M', icon: Ruler },
] as const satisfies readonly EditorToolDefinition[]

export type EditorToolId = (typeof EDITOR_TOOLS)[number]['id']
