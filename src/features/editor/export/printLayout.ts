import { METERS_PER_FOOT } from '@/features/editor/utils/units'
import type { Unit } from '@/types/project'

/** Page layout for printable plan exports (all lengths in millimetres). */

export const PAPER_SIZES = {
  a4: { label: 'A4', width: 210, height: 297 },
  a3: { label: 'A3', width: 297, height: 420 },
  letter: { label: 'Letter', width: 215.9, height: 279.4 },
} as const

export type PaperSize = keyof typeof PAPER_SIZES
export type Orientation = 'auto' | 'portrait' | 'landscape'

/** Standard architectural scales (1:n), largest drawing first. */
export const PRINT_SCALES = [10, 20, 25, 50, 75, 100, 150, 200, 250, 500, 1000, 2000] as const

export const MM_PER_POINT = 25.4 / 72

export interface Box {
  x: number
  y: number
  width: number
  height: number
}

export interface PageLayout {
  width: number
  height: number
  orientation: 'portrait' | 'landscape'
  /** Drawing scale 1:scale. */
  scale: number
  header: Box
  /** Where the plan's bounding box goes on the page. */
  plan: Box
  footer: Box
}

export interface LayoutOptions {
  margin?: number
  headerHeight?: number
  footerHeight?: number
}

/** The largest standard scale at which a plan of `planWidth × planHeight` meters fits `area` mm. */
export function chooseScale(
  planWidth: number,
  planHeight: number,
  areaWidth: number,
  areaHeight: number,
): number {
  const needed = Math.max((planWidth * 1000) / areaWidth, (planHeight * 1000) / areaHeight)
  return PRINT_SCALES.find((scale) => scale >= needed) ?? Math.ceil(needed / 1000) * 1000
}

export function layoutPage(
  planWidth: number,
  planHeight: number,
  paper: PaperSize,
  orientation: Orientation,
  { margin = 12, headerHeight = 16, footerHeight = 12 }: LayoutOptions = {},
): PageLayout {
  const size = PAPER_SIZES[paper]
  const landscape = orientation === 'auto' ? planWidth >= planHeight : orientation === 'landscape'
  const width = landscape ? size.height : size.width
  const height = landscape ? size.width : size.height
  const area: Box = {
    x: margin,
    y: margin + headerHeight,
    width: width - margin * 2,
    height: height - margin * 2 - headerHeight - footerHeight,
  }
  const scale = chooseScale(planWidth, planHeight, area.width, area.height)
  const planBox = {
    width: (planWidth * 1000) / scale,
    height: (planHeight * 1000) / scale,
  }
  return {
    width,
    height,
    orientation: landscape ? 'landscape' : 'portrait',
    scale,
    header: { x: margin, y: margin, width: area.width, height: headerHeight },
    plan: {
      x: area.x + (area.width - planBox.width) / 2,
      y: area.y + (area.height - planBox.height) / 2,
      ...planBox,
    },
    footer: {
      x: margin,
      y: height - margin - footerHeight,
      width: area.width,
      height: footerHeight,
    },
  }
}

const METRIC_BARS = [0.5, 1, 2, 5, 10, 20, 50, 100, 200, 500]
const IMPERIAL_BARS = [1, 2, 5, 10, 20, 50, 100, 200, 500, 1000]

/**
 * A scale bar length that is a round number in the project's unit and at most
 * `maxLength` drawing units long, where `unitsPerMeter` converts meters to
 * drawing units (mm on paper, or pixels).
 */
export function scaleBar(
  unit: Unit,
  unitsPerMeter: number,
  maxLength: number,
): { meters: number; length: number; label: string } {
  const candidates =
    unit === 'm'
      ? METRIC_BARS.map((m) => ({ meters: m, label: `${m} m` }))
      : IMPERIAL_BARS.map((ft) => ({ meters: ft * METERS_PER_FOOT, label: `${ft} ft` }))
  let best = candidates[0] ?? { meters: 1, label: '1 m' }
  for (const candidate of candidates) {
    if (candidate.meters * unitsPerMeter <= maxLength) best = candidate
  }
  return { ...best, length: best.meters * unitsPerMeter }
}
