/**
 * Canvas palettes. Konva draws to <canvas>, which can't read CSS variables, so
 * these mirror the theme tokens in index.css. The editor is always dark; the
 * print palette is used for PNG/PDF export.
 */
export interface CanvasPalette {
  background: string
  gridMinor: string
  gridMajor: string
  axis: string

  wall: string
  wallHover: string
  selection: string
  selectionSoft: string

  roomFill: string
  roomFillHover: string
  /** Opacity of the floor colour drawn under each room. */
  floorTint: number
  roomName: string
  roomArea: string

  door: string
  window: string
  windowFill: string

  furnitureStroke: string
  furnitureOpacity: number

  labelBackground: string
  labelText: string
}

export const EDITOR_PALETTE = {
  background: '#141414',
  gridMinor: 'rgba(255, 255, 255, 0.045)',
  gridMajor: 'rgba(255, 255, 255, 0.1)',
  axis: 'rgba(255, 255, 255, 0.18)',

  wall: '#d4d4d4',
  wallHover: '#f5f5f5',
  selection: '#3b82f6',
  selectionSoft: 'rgba(59, 130, 246, 0.18)',

  roomFill: 'rgba(148, 163, 184, 0.06)',
  roomFillHover: 'rgba(148, 163, 184, 0.12)',
  floorTint: 0.16,
  roomName: '#e5e5e5',
  roomArea: '#a3a3a3',

  door: '#a3a3a3',
  window: '#7dd3fc',
  windowFill: 'rgba(125, 211, 252, 0.18)',

  furnitureStroke: 'rgba(10, 10, 10, 0.75)',
  furnitureOpacity: 0.92,

  labelBackground: 'rgba(10, 10, 10, 0.82)',
  labelText: '#fafafa',
} as const satisfies CanvasPalette

export const PRINT_PALETTE = {
  background: '#ffffff',
  gridMinor: 'rgba(15, 23, 42, 0.05)',
  gridMajor: 'rgba(15, 23, 42, 0.1)',
  axis: 'rgba(15, 23, 42, 0.15)',

  wall: '#262626',
  wallHover: '#262626',
  selection: '#262626',
  selectionSoft: 'transparent',

  roomFill: 'rgba(0, 0, 0, 0)',
  roomFillHover: 'rgba(0, 0, 0, 0)',
  floorTint: 0.35,
  roomName: '#171717',
  roomArea: '#525252',

  door: '#404040',
  window: '#0284c7',
  windowFill: 'rgba(14, 165, 233, 0.12)',

  furnitureStroke: 'rgba(23, 23, 23, 0.7)',
  furnitureOpacity: 1,

  labelBackground: 'rgba(255, 255, 255, 0.9)',
  labelText: '#171717',
} as const satisfies CanvasPalette

/** Overlay-only colours (previews, snapping, handles), editor palette only. */
export const CANVAS_COLORS = {
  ...EDITOR_PALETTE,

  draft: 'rgba(59, 130, 246, 0.55)',
  draftOutline: '#60a5fa',
  ghost: 'rgba(96, 165, 250, 0.9)',

  snapEndpoint: '#f59e0b',
  snapWall: '#34d399',
  snapGrid: '#60a5fa',

  measure: '#fbbf24',

  handleFill: '#0a0a0a',
  handleStroke: '#3b82f6',

  /** The home's boundary and the shade outside it. */
  boundary: '#a78bfa',
  boundaryLabel: '#ddd6fe',
  outside: 'rgba(0, 0, 0, 0.32)',

  /** The floor below, shown faintly. */
  ghostFill: 'rgba(148, 163, 184, 0.1)',
  ghostStroke: 'rgba(148, 163, 184, 0.45)',
} as const
