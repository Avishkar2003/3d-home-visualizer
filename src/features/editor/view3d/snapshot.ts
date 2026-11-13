import { PerspectiveCamera, Vector2, type Camera, type Scene, type WebGLRenderer } from 'three'
import type { SnapshotOptions } from '@/features/editor/store/editorStore'

/** Largest image this renderer can produce, in pixels per side. */
export function maxSnapshotSize(gl: WebGLRenderer): number {
  const context = gl.getContext()
  const viewport = context.getParameter(context.MAX_VIEWPORT_DIMS) as Int32Array | null
  const renderbuffer = context.getParameter(context.MAX_RENDERBUFFER_SIZE) as number
  return Math.min(viewport?.[0] ?? 4096, viewport?.[1] ?? 4096, renderbuffer || 4096)
}

/**
 * Renders the scene from the current camera at `width × height` and returns
 * a PNG. The canvas's drawing buffer is resized for one frame and restored
 * immediately (its CSS size doesn't change, so nothing flickers).
 */
export async function renderSnapshot(
  gl: WebGLRenderer,
  scene: Scene,
  camera: Camera,
  { width, height }: SnapshotOptions,
): Promise<Blob> {
  const limit = maxSnapshotSize(gl)
  if (width > limit || height > limit) {
    throw new Error(`This device can render images up to ${limit} pixels wide.`)
  }
  const previousSize = gl.getSize(new Vector2())
  const previousRatio = gl.getPixelRatio()
  const shot = camera.clone()
  if (shot instanceof PerspectiveCamera) {
    shot.aspect = width / height
    shot.updateProjectionMatrix()
  }
  let pending: Promise<Blob | null>
  gl.setPixelRatio(1)
  gl.setSize(width, height, false)
  try {
    gl.render(scene, shot)
    // toBlob copies the drawing buffer synchronously; encoding happens later.
    pending = new Promise((resolve) => {
      gl.domElement.toBlob(resolve, 'image/png')
    })
  } finally {
    gl.setPixelRatio(previousRatio)
    gl.setSize(previousSize.x, previousSize.y, false)
  }
  const blob = await pending
  if (!blob) throw new Error('The browser could not encode the image.')
  return blob
}
