import type { Unit } from '@/types/project'

/** All geometry is stored in meters; these helpers convert for display and input. */

export const METERS_PER_FOOT = 0.3048
export const METERS_PER_INCH = 0.0254
const SQUARE_METERS_PER_SQUARE_FOOT = METERS_PER_FOOT * METERS_PER_FOOT

/** "3.25 m" or "10′ 8″" (nearest inch). */
export function formatLength(meters: number, unit: Unit): string {
  if (unit === 'm') return `${meters.toFixed(2)} m`

  const totalInches = Math.round(Math.abs(meters) / METERS_PER_INCH)
  const sign = meters < 0 && totalInches > 0 ? '-' : ''
  const feet = Math.floor(totalInches / 12)
  const inches = totalInches % 12
  if (feet === 0) return `${sign}${inches}″`
  return inches === 0 ? `${sign}${feet}′` : `${sign}${feet}′ ${inches}″`
}

/** "12.4 m²" or "133 ft²". */
export function formatArea(squareMeters: number, unit: Unit): string {
  if (unit === 'm') return `${squareMeters.toFixed(1)} m²`
  return `${Math.round(squareMeters / SQUARE_METERS_PER_SQUARE_FOOT).toString()} ft²`
}

const NUMBER = String.raw`(\d+(?:\.\d+)?|\.\d+)`
const FEET_MARK = String.raw`(?:'|′|ft|feet|foot)`
const INCH_MARK = String.raw`(?:"|″|in|inch|inches)`

const FEET_AND_INCHES = new RegExp(
  String.raw`^${NUMBER}\s*${FEET_MARK}\s*(?:${NUMBER}\s*${INCH_MARK}?)?$`,
)
const INCHES_ONLY = new RegExp(String.raw`^${NUMBER}\s*${INCH_MARK}$`)
const METRIC = new RegExp(String.raw`^${NUMBER}\s*(mm|cm|m)$`)
const PLAIN = new RegExp(String.raw`^${NUMBER}$`)

/**
 * Parses a user-typed length into meters. Accepts metric ("3.5", "350cm", "3.5 m"),
 * imperial ("10'6\"", "10 ft 6 in", "10′ 6″", "126in") and plain numbers, which are
 * read in the project unit. Returns `null` for anything else (including negatives).
 */
export function parseLength(input: string, unit: Unit): number | null {
  const text = input.trim().toLowerCase().replace(',', '.')
  if (!text) return null

  let match = FEET_AND_INCHES.exec(text)
  if (match) {
    const feet = Number(match[1])
    const inches = match[2] === undefined ? 0 : Number(match[2])
    return feet * METERS_PER_FOOT + inches * METERS_PER_INCH
  }

  match = INCHES_ONLY.exec(text)
  if (match) return Number(match[1]) * METERS_PER_INCH

  match = METRIC.exec(text)
  if (match) {
    const value = Number(match[1])
    const suffix = match[2]
    if (suffix === 'mm') return value / 1000
    if (suffix === 'cm') return value / 100
    return value
  }

  match = PLAIN.exec(text)
  if (match) {
    const value = Number(match[1])
    return unit === 'm' ? value : value * METERS_PER_FOOT
  }

  return null
}

export interface GridOption {
  /** Grid step in meters. */
  size: number
  label: string
}

export const GRID_OPTIONS: Record<Unit, readonly GridOption[]> = {
  m: [
    { size: 0.05, label: '5 cm' },
    { size: 0.1, label: '10 cm' },
    { size: 0.25, label: '25 cm' },
    { size: 0.5, label: '50 cm' },
    { size: 1, label: '1 m' },
  ],
  ft: [
    { size: METERS_PER_INCH, label: '1″' },
    { size: 3 * METERS_PER_INCH, label: '3″' },
    { size: 6 * METERS_PER_INCH, label: '6″' },
    { size: METERS_PER_FOOT, label: '1′' },
    { size: 2 * METERS_PER_FOOT, label: '2′' },
  ],
}

export const DEFAULT_GRID_SIZE: Record<Unit, number> = {
  m: 0.1,
  ft: 6 * METERS_PER_INCH,
}

/** Spacing for the emphasised grid lines: the first of 1/5/10/50 units larger than the grid step. */
export function majorGridSpacing(gridSize: number, unit: Unit): number {
  const base = unit === 'm' ? 1 : METERS_PER_FOOT
  for (const multiple of [1, 5, 10, 50]) {
    const spacing = base * multiple
    if (spacing > gridSize * 1.5) return spacing
  }
  return base * 100
}

/** Parses an angle in degrees: "90", "90°", "-45.5 deg". */
export function parseAngle(input: string): number | null {
  const match = /^\s*(-?\d+(?:[.,]\d+)?)\s*(?:°|deg)?\s*$/i.exec(input)
  if (!match?.[1]) return null
  return Number(match[1].replace(',', '.'))
}
