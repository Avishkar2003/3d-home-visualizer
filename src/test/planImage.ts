import type { PixelImage } from '@/features/editor/import/detectFloorPlan'

/**
 * Tiny raster drawing helpers for floor plan detection tests: synthetic
 * plans with known walls, doors and windows, drawn into RGBA pixel buffers.
 */

type Rgba = readonly [number, number, number, number?]

export const BLACK: Rgba = [20, 20, 20]
export const GREY: Rgba = [150, 150, 150]
export const BLUE: Rgba = [40, 70, 160]

export function blankImage(
  width: number,
  height: number,
  paper: Rgba = [255, 255, 255],
): PixelImage {
  const data = new Uint8ClampedArray(width * height * 4)
  for (let i = 0; i < width * height; i += 1) {
    data[i * 4] = paper[0]
    data[i * 4 + 1] = paper[1]
    data[i * 4 + 2] = paper[2]
    data[i * 4 + 3] = paper[3] ?? 255
  }
  return { width, height, data }
}

export function setPixel(image: PixelImage, x: number, y: number, color: Rgba): void {
  const px = Math.round(x)
  const py = Math.round(y)
  if (px < 0 || py < 0 || px >= image.width || py >= image.height) return
  const o = (py * image.width + px) * 4
  image.data[o] = color[0]
  image.data[o + 1] = color[1]
  image.data[o + 2] = color[2]
  image.data[o + 3] = color[3] ?? 255
}

/** Fills [x0, x1) × [y0, y1). */
export function fillRect(
  image: PixelImage,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  color: Rgba = BLACK,
): void {
  for (let y = y0; y < y1; y += 1) for (let x = x0; x < x1; x += 1) setPixel(image, x, y, color)
}

/** A one-pixel line. */
export function strokeLine(
  image: PixelImage,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  color: Rgba = BLACK,
): void {
  const steps = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0), 1) * 2
  for (let i = 0; i <= steps; i += 1) {
    setPixel(image, x0 + ((x1 - x0) * i) / steps, y0 + ((y1 - y0) * i) / steps, color)
  }
}

/** A one-pixel arc around (cx, cy), angles in degrees (0 = +x, 90 = +y). */
export function strokeArc(
  image: PixelImage,
  cx: number,
  cy: number,
  radius: number,
  fromDegrees: number,
  toDegrees: number,
  color: Rgba = BLACK,
): void {
  const steps = Math.ceil(radius * 4)
  for (let i = 0; i <= steps; i += 1) {
    const angle = ((fromDegrees + ((toDegrees - fromDegrees) * i) / steps) * Math.PI) / 180
    setPixel(image, cx + radius * Math.cos(angle), cy + radius * Math.sin(angle), color)
  }
}

/**
 * A 15 × 10 m two-room plan at 20 px/m (outer faces at x 40–340, y 40–240,
 * outer walls 5 px, the middle wall 3 px), with:
 * - a window in the top wall (x 200–240) drawn as two thin lines,
 * - a door in the middle wall (y 100–120) hinged at the top, opening to +x,
 * - an entrance door in the bottom wall (x 260–280) hinged on the left, opening out (+y),
 * - room labels, a blue dimension line and a logo, which must be ignored.
 */
export function samplePlanImage(paper: Rgba = [255, 255, 255]): PixelImage {
  const image = blankImage(400, 300, paper)
  // Outer walls, with the window and entrance gaps.
  fillRect(image, 40, 40, 200, 45)
  fillRect(image, 240, 40, 340, 45)
  fillRect(image, 40, 235, 260, 240)
  fillRect(image, 280, 235, 340, 240)
  fillRect(image, 40, 40, 45, 240)
  fillRect(image, 335, 40, 340, 240)
  // Window: two thin lines across the gap.
  strokeLine(image, 200, 41, 239, 41, GREY)
  strokeLine(image, 200, 43, 239, 43, GREY)
  // Middle wall (centre x = 140) with a door gap.
  fillRect(image, 139, 45, 142, 100)
  fillRect(image, 139, 120, 142, 235)
  strokeLine(image, 140.5, 100, 160.5, 100)
  strokeArc(image, 140.5, 100, 20, 0, 90)
  // Entrance: leaf hanging down from the hinge and the swing outside.
  strokeLine(image, 260, 237.5, 260, 257.5)
  strokeArc(image, 260, 237.5, 20, 0, 90)
  // Room labels (thin strokes).
  for (const [x, y] of [
    [70, 130],
    [200, 150],
  ] as const) {
    for (let i = 0; i < 6; i += 1) {
      strokeLine(image, x + i * 6, y, x + i * 6 + 3, y + 8)
      strokeLine(image, x + i * 6, y + 8, x + i * 6 + 4, y)
    }
  }
  // A blue dimension line above the plan.
  fillRect(image, 40, 18, 340, 20, BLUE)
  // A solid logo in the corner, not connected to the house.
  fillRect(image, 365, 262, 385, 282)
  return image
}
