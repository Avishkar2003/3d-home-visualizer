import { PRINT_PALETTE } from '@/features/editor/canvas2d/colors'
import { drawPlan, planContentBounds, type PlanDrawing } from '@/features/editor/export/drawPlan'
import { THUMBNAIL_MAX_LENGTH } from '@/lib/projects/schema'

/** Dashboard cards are 4:3. */
export const THUMBNAIL_WIDTH = 480
export const THUMBNAIL_HEIGHT = 360
const PADDING = 24
/** Don't blow tiny plans up beyond this (pixels per meter). */
const MAX_SCALE = 120

/**
 * A small image of the plan for the dashboard, as a data URL (WebP, or JPEG
 * where WebP encoding isn't supported). Returns null for an empty plan (no
 * thumbnail) and undefined when this environment can't draw (keep the old one).
 */
export function renderThumbnail(plan: PlanDrawing): string | null | undefined {
  const bounds = planContentBounds(plan.data)
  if (!bounds) return null
  const canvas = document.createElement('canvas')
  canvas.width = THUMBNAIL_WIDTH
  canvas.height = THUMBNAIL_HEIGHT
  const ctx = canvas.getContext('2d')
  if (!ctx) return undefined

  const width = Math.max(bounds.maxX - bounds.minX, 0.5)
  const height = Math.max(bounds.maxY - bounds.minY, 0.5)
  const scale = Math.min(
    (THUMBNAIL_WIDTH - PADDING * 2) / width,
    (THUMBNAIL_HEIGHT - PADDING * 2) / height,
    MAX_SCALE,
  )
  ctx.fillStyle = PRINT_PALETTE.background
  ctx.fillRect(0, 0, THUMBNAIL_WIDTH, THUMBNAIL_HEIGHT)
  drawPlan(ctx, plan, {
    scale,
    offsetX: THUMBNAIL_WIDTH / 2 - ((bounds.minX + bounds.maxX) / 2) * scale,
    offsetY: THUMBNAIL_HEIGHT / 2 - ((bounds.minY + bounds.maxY) / 2) * scale,
    palette: PRINT_PALETTE,
    labels: false,
    dimensions: false,
  })

  let url = canvas.toDataURL('image/webp', 0.85)
  if (!url.startsWith('data:image/webp')) url = canvas.toDataURL('image/jpeg', 0.85)
  return url.length <= THUMBNAIL_MAX_LENGTH ? url : undefined
}
