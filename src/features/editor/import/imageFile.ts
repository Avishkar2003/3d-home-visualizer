import type { PixelImage } from '@/features/editor/import/detectFloorPlan'
import { UNDERLAY_MAX_LENGTH } from '@/lib/projects/schema'

/**
 * Reading a floor plan image in the browser: decoding, a downscaled copy for
 * analysis, and a compressed copy to keep as the tracing image.
 */

export const ACCEPTED_IMAGE_TYPES = [
  'image/png',
  'image/jpeg',
  'image/webp',
  'image/gif',
  'image/bmp',
]
export const MAX_IMAGE_BYTES = 30 * 1024 * 1024
/** Analysis is fast enough at this size and walls stay several pixels thick. */
const ANALYSIS_MAX_SIDE = 1600
const UNDERLAY_MAX_SIDE = 2000

export type ImageImportProblem = 'pdf' | 'unsupported' | 'too-large' | 'unreadable' | 'too-small'

export class ImageImportError extends Error {
  readonly problem: ImageImportProblem
  constructor(problem: ImageImportProblem) {
    super(IMAGE_IMPORT_MESSAGES[problem])
    this.name = 'ImageImportError'
    this.problem = problem
  }
}

export const IMAGE_IMPORT_MESSAGES: Record<ImageImportProblem, string> = {
  pdf: 'PDFs can’t be read yet. Save the page as a PNG or JPG image and upload that.',
  unsupported: 'That file isn’t an image. Upload a PNG, JPG or WebP picture of the plan.',
  'too-large': 'That image is over 30 MB. Use a smaller copy.',
  unreadable:
    'The image couldn’t be opened. It may be damaged or in a format this browser can’t show.',
  'too-small': 'That image is too small to read. Use one at least 200 pixels wide.',
}

/** Checks the file before decoding it. */
export function checkImageFile(
  file: Pick<File, 'type' | 'name' | 'size'>,
): ImageImportProblem | null {
  const name = file.name.toLowerCase()
  if (file.type === 'application/pdf' || name.endsWith('.pdf')) return 'pdf'
  if (!ACCEPTED_IMAGE_TYPES.includes(file.type)) return 'unsupported'
  if (file.size > MAX_IMAGE_BYTES) return 'too-large'
  return null
}

export function decodeImage(file: Blob): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file)
    const image = new Image()
    image.onload = () => {
      URL.revokeObjectURL(url)
      resolve(image)
    }
    image.onerror = () => {
      URL.revokeObjectURL(url)
      reject(new ImageImportError('unreadable'))
    }
    image.src = url
  })
}

function fit(width: number, height: number, maxSide: number) {
  const scale = Math.min(1, maxSide / Math.max(width, height))
  return {
    width: Math.max(1, Math.round(width * scale)),
    height: Math.max(1, Math.round(height * scale)),
  }
}

function drawScaled(image: CanvasImageSource, width: number, height: number) {
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const context = canvas.getContext('2d', { willReadFrequently: true })
  if (!context) throw new ImageImportError('unreadable')
  // Transparent areas become paper.
  context.fillStyle = '#ffffff'
  context.fillRect(0, 0, width, height)
  context.imageSmoothingQuality = 'high'
  context.drawImage(image, 0, 0, width, height)
  return { canvas, context }
}

/** Pixels for `detectFloorPlan`, downscaled so the longest side is at most 1600 px. */
export function analysisPixels(image: HTMLImageElement): PixelImage {
  if (Math.max(image.naturalWidth, image.naturalHeight) < 200) {
    throw new ImageImportError('too-small')
  }
  const size = fit(image.naturalWidth, image.naturalHeight, ANALYSIS_MAX_SIDE)
  const { context } = drawScaled(image, size.width, size.height)
  const { data } = context.getImageData(0, 0, size.width, size.height)
  return { width: size.width, height: size.height, data }
}

/**
 * A compressed data URL of the image for the tracing background (WebP, or
 * JPEG where WebP encoding isn't available), shrunk until it fits the limit.
 */
export function underlayDataUrl(image: HTMLImageElement): string {
  let maxSide = UNDERLAY_MAX_SIDE
  for (;;) {
    const size = fit(image.naturalWidth, image.naturalHeight, maxSide)
    const { canvas } = drawScaled(image, size.width, size.height)
    let url = canvas.toDataURL('image/webp', 0.85)
    if (!url.startsWith('data:image/webp')) url = canvas.toDataURL('image/jpeg', 0.85)
    if (url.length <= UNDERLAY_MAX_LENGTH || maxSide <= 400) {
      if (url.length > UNDERLAY_MAX_LENGTH) throw new ImageImportError('too-large')
      return url
    }
    maxSide = Math.round(maxSide * 0.7)
  }
}
