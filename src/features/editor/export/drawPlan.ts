import { getCatalogItem, planSymbol } from '@/features/editor/catalog/catalog'
import type { CanvasPalette } from '@/features/editor/canvas2d/colors'
import { traceDoorSymbol, traceFurnitureShape } from '@/features/editor/canvas2d/symbolPaths'
import { surfaceColor } from '@/features/editor/materials/textures'
import { furnitureCorners, furnitureDrawOrder, sizeOf } from '@/features/editor/utils/furniture'
import { boundsOf, type Point, type Rect } from '@/features/editor/utils/geometry'
import { openingSegment } from '@/features/editor/utils/openings'
import type { DetectedRoom } from '@/features/editor/utils/roomDetection'
import { formatArea, formatLength } from '@/features/editor/utils/units'
import {
  computeWallJoins,
  wallDirection,
  wallEnd,
  wallLength,
  wallNormal,
  wallPieces,
  wallSegmentOutline,
  wallStart,
} from '@/features/editor/utils/walls'
import type { ProjectData } from '@/types/project'

/*
 * Draws the plan onto a plain 2D canvas (exports and thumbnails). Uses the
 * same geometry and symbol paths as the Konva editor layers.
 */

export const PLAN_FONT = '"Geist Variable", ui-sans-serif, system-ui, sans-serif'
const DEG = Math.PI / 180
const MIN_LABEL_WIDTH = 36

export interface PlanDrawing {
  data: ProjectData
  roomShapes: ReadonlyMap<string, DetectedRoom>
}

export interface PlanDrawOptions {
  /** Pixels per meter. */
  scale: number
  /** pixel = world × scale + offset */
  offsetX: number
  offsetY: number
  palette: CanvasPalette
  furniture?: boolean
  labels?: boolean
  dimensions?: boolean
  /** Canvas pixels per CSS pixel, for line widths and text (e.g. 2.08 at 200 DPI). */
  pixelSize?: number
}

/** Extent of everything drawn (wall outlines and furniture), or null for an empty plan. */
export function planContentBounds(data: Pick<ProjectData, 'walls' | 'furniture'>): Rect | null {
  const points: Point[] = []
  for (const wall of data.walls) {
    points.push(...wallSegmentOutline(wall, 0, wallLength(wall), true, true))
  }
  for (const item of data.furniture) points.push(...furnitureCorners(item, sizeOf(item)))
  return points.length > 0 ? boundsOf(points) : null
}

/** `text` shortened with an ellipsis to fit `maxWidth` (as measured by the context). */
export function fitText(
  ctx: Pick<CanvasRenderingContext2D, 'measureText'>,
  text: string,
  maxWidth: number,
): string {
  if (ctx.measureText(text).width <= maxWidth) return text
  let end = text.length
  while (end > 0 && ctx.measureText(`${text.slice(0, end)}…`).width > maxWidth) end -= 1
  return end > 0 ? `${text.slice(0, end)}…` : ''
}

function polygonPath(ctx: CanvasRenderingContext2D, points: readonly Point[]) {
  ctx.beginPath()
  points.forEach((p, i) => {
    if (i === 0) ctx.moveTo(p.x, p.y)
    else ctx.lineTo(p.x, p.y)
  })
  ctx.closePath()
}

export function drawPlan(
  ctx: CanvasRenderingContext2D,
  { data, roomShapes }: PlanDrawing,
  {
    scale,
    offsetX,
    offsetY,
    palette,
    furniture = true,
    labels = true,
    dimensions = false,
    pixelSize = 1,
  }: PlanDrawOptions,
): void {
  /** One CSS pixel in meters. */
  const px = pixelSize / scale
  const toPixel = (p: Point): Point => ({ x: p.x * scale + offsetX, y: p.y * scale + offsetY })

  ctx.save()
  ctx.setTransform(scale, 0, 0, scale, offsetX, offsetY)
  ctx.lineJoin = 'round'

  // Floors (faint tint of each room's floor colour/material).
  ctx.globalAlpha = palette.floorTint
  for (const room of data.rooms) {
    const shape = roomShapes.get(room.id)
    if (!shape) continue
    polygonPath(ctx, shape.polygon)
    ctx.fillStyle = surfaceColor(room.floorColor, room.floorTexture)
    ctx.fill()
  }
  ctx.globalAlpha = 1

  // Furniture (rugs first), under the walls.
  if (furniture) {
    for (const item of furnitureDrawOrder(data.furniture)) {
      const catalog = getCatalogItem(item.itemId)
      const size = sizeOf(item)
      ctx.save()
      ctx.translate(item.x, item.y)
      ctx.rotate(item.rotation * DEG)
      ctx.globalAlpha = palette.furnitureOpacity
      ctx.lineWidth = px
      ctx.strokeStyle = palette.furnitureStroke
      if (catalog) {
        const primary = surfaceColor(item.color ?? catalog.defaultColor, item.texture)
        const { x: sx, y: sy } = item.scale
        for (const s of planSymbol(catalog, primary)) {
          traceFurnitureShape(
            ctx,
            s.kind,
            s.x * sx,
            s.y * sy,
            s.w * sx,
            s.d * sy,
            s.radius * Math.min(sx, sy),
          )
          ctx.fillStyle = s.color
          ctx.fill()
          ctx.stroke()
        }
      } else {
        traceFurnitureShape(ctx, 'rect', 0, 0, size.width, size.depth, 0)
        ctx.fillStyle = '#a3a3a3'
        ctx.fill()
        ctx.stroke()
      }
      ctx.restore()
    }
  }

  // Walls with doors and windows cut out.
  const joins = computeWallJoins(data.walls)
  const openingsByWall = new Map<string, { offset: number; width: number }[]>()
  for (const opening of [...data.doors, ...data.windows]) {
    const list = openingsByWall.get(opening.wallId) ?? []
    list.push(opening)
    openingsByWall.set(opening.wallId, list)
  }
  ctx.fillStyle = palette.wall
  for (const wall of data.walls) {
    const length = wallLength(wall)
    const join = joins.get(wall.id)
    for (const piece of wallPieces(length, openingsByWall.get(wall.id) ?? [])) {
      polygonPath(
        ctx,
        wallSegmentOutline(
          wall,
          piece.from,
          piece.to,
          (join?.start ?? false) && piece.from === 0,
          (join?.end ?? false) && piece.to === length,
        ),
      )
      ctx.fill()
    }
  }

  // Doors and windows.
  const wallsById = new Map(data.walls.map((w) => [w.id, w]))
  ctx.lineWidth = 1.5 * px
  ctx.strokeStyle = palette.door
  for (const door of data.doors) {
    const wall = wallsById.get(door.wallId)
    if (!wall) continue
    ctx.beginPath()
    traceDoorSymbol(ctx, wall, door)
    ctx.stroke()
  }
  ctx.strokeStyle = palette.window
  for (const win of data.windows) {
    const wall = wallsById.get(win.wallId)
    if (!wall) continue
    const { a, b } = openingSegment(wall, win.offset, win.width)
    const n = wallNormal(wall)
    const h = wall.thickness / 2
    polygonPath(ctx, [
      { x: a.x + n.x * h, y: a.y + n.y * h },
      { x: b.x + n.x * h, y: b.y + n.y * h },
      { x: b.x - n.x * h, y: b.y - n.y * h },
      { x: a.x - n.x * h, y: a.y - n.y * h },
    ])
    ctx.fillStyle = palette.windowFill
    ctx.fill()
    ctx.stroke()
    ctx.beginPath()
    ctx.moveTo(a.x, a.y)
    ctx.lineTo(b.x, b.y)
    ctx.stroke()
  }
  ctx.restore()

  // Text is drawn in pixel space so tiny world-unit font sizes never occur.
  ctx.save()
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  ctx.textAlign = 'center'
  ctx.textBaseline = 'alphabetic'
  if (labels) {
    for (const room of data.rooms) {
      const shape = roomShapes.get(room.id)
      if (!shape) continue
      const bounds = boundsOf(shape.polygon)
      const maxWidth = Math.min(
        220 * pixelSize,
        (bounds.maxX - bounds.minX) * scale - 8 * pixelSize,
      )
      if (maxWidth < MIN_LABEL_WIDTH * pixelSize) continue
      const at = toPixel(shape.labelPoint)
      ctx.font = `600 ${13 * pixelSize}px ${PLAN_FONT}`
      ctx.fillStyle = palette.roomName
      ctx.fillText(fitText(ctx, room.label, maxWidth), at.x, at.y - 2 * pixelSize)
      ctx.font = `${11 * pixelSize}px ${PLAN_FONT}`
      ctx.fillStyle = palette.roomArea
      ctx.fillText(
        fitText(ctx, formatArea(room.area, data.unit), maxWidth),
        at.x,
        at.y + 12 * pixelSize,
      )
    }
  }
  if (dimensions) {
    ctx.font = `${10 * pixelSize}px ${PLAN_FONT}`
    ctx.textBaseline = 'middle'
    for (const wall of data.walls) {
      const length = wallLength(wall)
      if (length * scale < 40 * pixelSize) continue
      const d = wallDirection(wall)
      const mid = {
        x: (wallStart(wall).x + wallEnd(wall).x) / 2,
        y: (wallStart(wall).y + wallEnd(wall).y) / 2,
      }
      const text = formatLength(length, data.unit)
      const width = ctx.measureText(text).width + 8 * pixelSize
      const height = 14 * pixelSize
      // Outward normal of the wall (for clockwise rooms); push the label clear
      // of the wall by half its own extent in that direction.
      const normal = { x: d.y, y: -d.x }
      const clearance =
        (wall.thickness / 2) * scale +
        6 * pixelSize +
        Math.abs(normal.x) * (width / 2) +
        Math.abs(normal.y) * (height / 2)
      const center = toPixel(mid)
      const at = { x: center.x + normal.x * clearance, y: center.y + normal.y * clearance }
      ctx.fillStyle = palette.labelBackground
      ctx.beginPath()
      ctx.roundRect(at.x - width / 2, at.y - height / 2, width, height, 3 * pixelSize)
      ctx.fill()
      ctx.fillStyle = palette.labelText
      ctx.fillText(text, at.x, at.y)
    }
  }
  ctx.restore()
}
