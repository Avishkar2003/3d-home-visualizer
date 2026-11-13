import { memo, useEffect, useState } from 'react'
import { Image as KonvaImage, Layer } from 'react-konva'
import type { Underlay } from '@/types/project'

/**
 * The editor canvas is dark and floor plans are drawn dark-on-white, so the
 * tracing image is shown as an inverted greyscale copy: the paper disappears
 * into the background and the lines show up light.
 */
function invertedCopy(image: HTMLImageElement): HTMLCanvasElement | null {
  const canvas = document.createElement('canvas')
  canvas.width = image.naturalWidth
  canvas.height = image.naturalHeight
  const context = canvas.getContext('2d')
  if (!context) return null
  context.drawImage(image, 0, 0)
  const pixels = context.getImageData(0, 0, canvas.width, canvas.height)
  const { data } = pixels
  for (let i = 0; i < data.length; i += 4) {
    const lum = 0.299 * (data[i] ?? 0) + 0.587 * (data[i + 1] ?? 0) + 0.114 * (data[i + 2] ?? 0)
    const value = 255 - lum
    data[i] = value
    data[i + 1] = value
    data[i + 2] = value
  }
  context.putImageData(pixels, 0, 0)
  return canvas
}

/** Decoded images by data URL; only the current one is kept. */
const decoded = new Map<string, HTMLCanvasElement>()

function useUnderlayImage(src: string): HTMLCanvasElement | null {
  const [loaded, setLoaded] = useState<{ src: string; canvas: HTMLCanvasElement } | null>(null)
  useEffect(() => {
    if (decoded.has(src)) return
    let cancelled = false
    const image = new Image()
    image.onload = () => {
      const canvas = invertedCopy(image)
      if (!canvas) return
      decoded.clear()
      decoded.set(src, canvas)
      if (!cancelled) setLoaded({ src, canvas })
    }
    image.src = src
    return () => {
      cancelled = true
    }
  }, [src])
  return loaded?.src === src ? loaded.canvas : (decoded.get(src) ?? null)
}

/** The imported floor plan image, under the plan, for tracing. */
export const UnderlayLayer = memo(function UnderlayLayer({ underlay }: { underlay: Underlay }) {
  const image = useUnderlayImage(underlay.src)
  return (
    <Layer listening={false}>
      {image ? (
        <KonvaImage
          image={image}
          x={underlay.x}
          y={underlay.y}
          width={underlay.width}
          height={underlay.height}
          opacity={underlay.opacity}
          perfectDrawEnabled={false}
        />
      ) : null}
    </Layer>
  )
})
