import type { Door, Wall, WindowOpening } from '@/types/project'

/** The editor is desktop-first; below this width we show a notice instead. */
export const EDITOR_MIN_WIDTH_PX = 1024

export const EDITOR_MIN_WIDTH_QUERY = `(min-width: ${EDITOR_MIN_WIDTH_PX}px)`

// ---- New object defaults (meters) ----

export const WALL_DEFAULTS: Pick<Wall, 'thickness' | 'height' | 'color' | 'texture'> = {
  thickness: 0.15,
  height: 2.7,
  color: '#f5f5f4',
  texture: null,
}

export const DOOR_DEFAULTS: Pick<Door, 'width' | 'type' | 'hinge' | 'side'> = {
  width: 0.9,
  type: 'single',
  hinge: 'start',
  side: 'left',
}

/** Doors have no height in the data model; this is the opening height used in 3D. */
export const DOOR_HEIGHT = 2.1

export const WINDOW_DEFAULTS: Pick<WindowOpening, 'width' | 'height' | 'sillHeight'> = {
  width: 1.2,
  height: 1.2,
  sillHeight: 0.9,
}

/** Allowed ranges for editable dimensions (meters). */
export const LIMITS = {
  wallLength: { min: 0.1, max: 200 },
  wallThickness: { min: 0.05, max: 1 },
  wallHeight: { min: 1, max: 10 },
  doorWidth: { min: 0.4, max: 4 },
  windowWidth: { min: 0.3, max: 6 },
  windowHeight: { min: 0.2, max: 4 },
  sillHeight: { min: 0, max: 4 },
  furnitureSize: { min: 0.05, max: 20 },
  roomLabel: { max: 60 },
} as const

/** Shorter clicks than this while drawing don't create a wall. */
export const MIN_WALL_LENGTH = 0.05

export const HISTORY_LIMIT = 100

/** Offset applied to duplicated walls (meters, both axes). */
export const DUPLICATE_OFFSET = 0.5

// ---- Viewport ----

/** Pixels per meter at 100% zoom. */
export const BASE_SCALE = 50
export const MIN_SCALE = 5
export const MAX_SCALE = 1000
export const ZOOM_STEP = 1.2

// ---- Pointer tolerances (screen pixels) ----

export const SNAP_RADIUS_PX = 10
export const HIT_RADIUS_PX = 6
export const HANDLE_RADIUS_PX = 7
export const OPENING_REACH_PX = 24
/** Distance of the furniture rotate handle behind the item. */
export const ROTATE_HANDLE_OFFSET_PX = 26
/** Furniture snaps flush to walls within this distance. */
export const FURNITURE_SNAP_PX = 12
