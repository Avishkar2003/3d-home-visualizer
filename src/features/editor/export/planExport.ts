import { PRINT_PALETTE } from '@/features/editor/canvas2d/colors'
import {
  drawPlan,
  fitText,
  PLAN_FONT,
  planContentBounds,
  type PlanDrawing,
} from '@/features/editor/export/drawPlan'
import { createImagePdf, deflate, rgbaToRgb } from '@/features/editor/export/pdf'
import {
  layoutPage,
  MM_PER_POINT,
  scaleBar,
  type Orientation,
  type PaperSize,
} from '@/features/editor/export/printLayout'
import type { Rect } from '@/features/editor/utils/geometry'
import { formatArea } from '@/features/editor/utils/units'
import { fileSlug } from '@/lib/download'
import type { Unit } from '@/types/project'

export const PNG_RESOLUTIONS = [
  { id: 'standard', label: 'Standard', pxPerMeter: 100 },
  { id: 'high', label: 'High', pxPerMeter: 200 },
] as const

export type PngResolution = (typeof PNG_RESOLUTIONS)[number]['id']

export interface PlanExportOptions {
  format: 'png' | 'pdf'
  resolution: PngResolution
  paper: PaperSize
  orientation: Orientation
  furniture: boolean
  dimensions: boolean
  /** PDF only: just the floor being edited, or one page per floor. */
  floors: 'current' | 'all'
}

/** A floor to export. `name` is printed when the project has more than one floor. */
export interface ExportFloor extends PlanDrawing {
  name?: string
}

export interface PlanExportInput {
  title: string
  /** At least one floor; a PNG shows the first. */
  floors: ExportFloor[]
}

export interface ExportResult {
  blob: Blob
  filename: string
}

/** Thrown when the plan has nothing to export. */
export class EmptyPlanError extends Error {
  constructor() {
    super('Draw some walls or add furniture before exporting.')
    this.name = 'EmptyPlanError'
  }
}

const PDF_DPI = 200
/** Browsers cap canvas sides around 16k px (Safari ~8k); stay well under. */
const MAX_CANVAS_SIDE = 8192
/** Empty space around the plan, meters. */
const PLAN_MARGIN = 0.5

function createCanvas(width: number, height: number) {
  const canvas = document.createElement('canvas')
  canvas.width = Math.round(width)
  canvas.height = Math.round(height)
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('This browser can’t draw images for export.')
  ctx.fillStyle = PRINT_PALETTE.background
  ctx.fillRect(0, 0, canvas.width, canvas.height)
  return { canvas, ctx }
}

function canvasToBlob(canvas: HTMLCanvasElement, type: string): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) resolve(blob)
      else reject(new Error('The browser could not encode the image.'))
    }, type)
  })
}

/** The extent of everything on these floors plus a margin (shared, so pages line up). */
function paddedBounds(floors: readonly PlanDrawing[]): Rect {
  const all = floors.map((floor) => planContentBounds(floor.data)).filter((b) => b !== null)
  if (all.length === 0) throw new EmptyPlanError()
  const bounds = {
    minX: Math.min(...all.map((b) => b.minX)),
    minY: Math.min(...all.map((b) => b.minY)),
    maxX: Math.max(...all.map((b) => b.maxX)),
    maxY: Math.max(...all.map((b) => b.maxY)),
  }
  return {
    minX: bounds.minX - PLAN_MARGIN,
    minY: bounds.minY - PLAN_MARGIN,
    maxX: bounds.maxX + PLAN_MARGIN,
    maxY: bounds.maxY + PLAN_MARGIN,
  }
}

function subtitle(floor: ExportFloor, extra: string): string {
  const area = floor.data.rooms.reduce((sum, room) => sum + room.area, 0)
  const date = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium' }).format(new Date())
  const parts = [floor.name, extra, date]
  if (area > 0) parts.push(`Floor area ${formatArea(area, floor.data.unit)}`)
  return parts.filter(Boolean).join('  ·  ')
}

/** A black-and-white alternating scale bar with its label above it. */
function drawScaleBar(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  unit: Unit,
  pxPerMeter: number,
  maxLength: number,
  pixelSize: number,
) {
  const bar = scaleBar(unit, pxPerMeter, maxLength)
  const height = 5 * pixelSize
  const segments = 4
  for (let i = 0; i < segments; i += 1) {
    ctx.fillStyle = i % 2 === 0 ? '#171717' : '#ffffff'
    ctx.fillRect(x + (bar.length / segments) * i, y, bar.length / segments, height)
  }
  ctx.strokeStyle = '#171717'
  ctx.lineWidth = pixelSize
  ctx.strokeRect(x, y, bar.length, height)
  ctx.fillStyle = '#404040'
  ctx.font = `${10 * pixelSize}px ${PLAN_FONT}`
  ctx.textAlign = 'left'
  ctx.textBaseline = 'bottom'
  ctx.fillText(`0`, x, y - 3 * pixelSize)
  ctx.textAlign = 'right'
  ctx.fillText(bar.label, x + bar.length, y - 3 * pixelSize)
}

function drawHeader(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  maxWidth: number,
  title: string,
  details: string,
  pixelSize: number,
) {
  ctx.textAlign = 'left'
  ctx.textBaseline = 'top'
  ctx.fillStyle = '#171717'
  ctx.font = `600 ${18 * pixelSize}px ${PLAN_FONT}`
  ctx.fillText(fitText(ctx, title, maxWidth), x, y)
  ctx.fillStyle = '#525252'
  ctx.font = `${11 * pixelSize}px ${PLAN_FONT}`
  ctx.fillText(fitText(ctx, details, maxWidth), x, y + 24 * pixelSize)
}

function drawCredit(ctx: CanvasRenderingContext2D, x: number, y: number, pixelSize: number) {
  ctx.textAlign = 'right'
  ctx.textBaseline = 'bottom'
  ctx.fillStyle = '#a3a3a3'
  ctx.font = `${9 * pixelSize}px ${PLAN_FONT}`
  ctx.fillText('Made with SpacePlanner', x, y)
}

async function exportPng(input: PlanExportInput, options: PlanExportOptions): Promise<Blob> {
  const floor = input.floors[0]
  if (!floor) throw new EmptyPlanError()
  const bounds = paddedBounds([floor])
  const planWidth = bounds.maxX - bounds.minX
  const planHeight = bounds.maxY - bounds.minY
  const wanted = PNG_RESOLUTIONS.find((r) => r.id === options.resolution)?.pxPerMeter ?? 100
  let pixelSize = wanted / 100
  const pad = 32 * pixelSize
  const header = 56 * pixelSize
  const footer = 40 * pixelSize
  // Keep the canvas within browser limits for very large plans.
  const fit = Math.min(
    1,
    (MAX_CANVAS_SIDE - pad * 2) / (planWidth * wanted),
    (MAX_CANVAS_SIDE - pad * 2 - header - footer) / (planHeight * wanted),
  )
  const scale = wanted * fit
  pixelSize = Math.max(1, pixelSize * Math.sqrt(fit))
  const width = Math.max(planWidth * scale + pad * 2, 360 * pixelSize)
  const height = planHeight * scale + pad * 2 + header + footer
  const { canvas, ctx } = createCanvas(width, height)

  drawHeader(ctx, pad, pad, width - pad * 2, input.title, subtitle(floor, ''), pixelSize)
  drawPlan(ctx, floor, {
    scale,
    offsetX: (width - planWidth * scale) / 2 - bounds.minX * scale,
    offsetY: pad + header - bounds.minY * scale,
    palette: PRINT_PALETTE,
    furniture: options.furniture,
    dimensions: options.dimensions,
    pixelSize,
  })
  drawScaleBar(
    ctx,
    pad,
    height - pad - 5 * pixelSize,
    floor.data.unit,
    scale,
    160 * pixelSize,
    pixelSize,
  )
  drawCredit(ctx, width - pad, height - pad, pixelSize)
  return canvasToBlob(canvas, 'image/png')
}

/**
 * One page per floor (empty floors are skipped), all at the same scale and in
 * the same place on the page, so printed floors can be laid over each other.
 */
async function exportPdf(input: PlanExportInput, options: PlanExportOptions): Promise<Blob> {
  const floors = input.floors.filter((floor) => planContentBounds(floor.data) !== null)
  const bounds = paddedBounds(floors)
  const planWidth = bounds.maxX - bounds.minX
  const planHeight = bounds.maxY - bounds.minY
  const page = layoutPage(planWidth, planHeight, options.paper, options.orientation)
  const pxPerMm = PDF_DPI / 25.4
  const pixelSize = PDF_DPI / 96
  const scale = (1000 / page.scale) * pxPerMm

  const pages = []
  for (const floor of floors) {
    const { canvas, ctx } = createCanvas(page.width * pxPerMm, page.height * pxPerMm)
    drawHeader(
      ctx,
      page.header.x * pxPerMm,
      page.header.y * pxPerMm,
      page.header.width * pxPerMm,
      input.title,
      subtitle(floor, `Scale 1:${String(page.scale)}`),
      pixelSize,
    )
    drawPlan(ctx, floor, {
      scale,
      offsetX: page.plan.x * pxPerMm - bounds.minX * scale,
      offsetY: page.plan.y * pxPerMm - bounds.minY * scale,
      palette: PRINT_PALETTE,
      furniture: options.furniture,
      dimensions: options.dimensions,
      pixelSize,
    })
    const footerBottom = (page.footer.y + page.footer.height) * pxPerMm
    drawScaleBar(
      ctx,
      page.footer.x * pxPerMm,
      footerBottom - 5 * pixelSize,
      floor.data.unit,
      scale,
      60 * pxPerMm,
      pixelSize,
    )
    drawCredit(ctx, (page.footer.x + page.footer.width) * pxPerMm, footerBottom, pixelSize)

    const pixels = ctx.getImageData(0, 0, canvas.width, canvas.height)
    pages.push({
      width: page.width / MM_PER_POINT,
      height: page.height / MM_PER_POINT,
      image: {
        width: canvas.width,
        height: canvas.height,
        data: await deflate(rgbaToRgb(pixels.data)),
      },
    })
  }
  const pdf = createImagePdf(pages, { title: input.title })
  return new Blob([pdf as BlobPart], { type: 'application/pdf' })
}

/** Renders the plan as a PNG image or a printable, true-scale PDF. */
export async function exportPlan(
  input: PlanExportInput,
  options: PlanExportOptions,
): Promise<ExportResult> {
  // Room labels use the app font; make sure it's loaded before drawing.
  if ('fonts' in document) await document.fonts.ready
  const slug = fileSlug(input.title)
  if (options.format === 'pdf') {
    return { blob: await exportPdf(input, options), filename: `${slug}-plan.pdf` }
  }
  const floorName = input.floors[0]?.name
  const floorSlug = floorName ? `-${fileSlug(floorName, 'floor')}` : ''
  return { blob: await exportPng(input, options), filename: `${slug}${floorSlug}-plan.png` }
}
