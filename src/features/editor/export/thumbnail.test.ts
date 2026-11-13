import { describe, expect, it, vi } from 'vitest'
import { renderThumbnail } from '@/features/editor/export/thumbnail'
import { createEmptyProjectData } from '@/lib/projects/factory'
import { rectangleWalls } from '@/test/plan'

describe('renderThumbnail', () => {
  it('returns null for an empty plan (no thumbnail)', () => {
    expect(renderThumbnail({ data: createEmptyProjectData(), roomShapes: new Map() })).toBeNull()
  })

  it('returns undefined where canvas drawing is unavailable (keep the old one)', () => {
    const data = { ...createEmptyProjectData(), walls: rectangleWalls('r', 0, 0, 4, 3) }
    expect(renderThumbnail({ data, roomShapes: new Map() })).toBeUndefined()
  })

  it('falls back to JPEG when the browser cannot encode WebP', () => {
    const data = { ...createEmptyProjectData(), walls: rectangleWalls('r', 0, 0, 4, 3) }
    const context = new Proxy(
      {},
      {
        get: (_t, key) => (key === 'measureText' ? () => ({ width: 0 }) : () => undefined),
        set: () => true,
      },
    )
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(
      context as unknown as CanvasRenderingContext2D,
    )
    const toDataURL = vi
      .spyOn(HTMLCanvasElement.prototype, 'toDataURL')
      .mockImplementation((type?: string) =>
        type === 'image/jpeg' ? 'data:image/jpeg;base64,AAA' : 'data:image/png;base64,AAA',
      )
    expect(renderThumbnail({ data, roomShapes: new Map() })).toBe('data:image/jpeg;base64,AAA')
    expect(toDataURL).toHaveBeenCalledWith('image/webp', 0.85)
  })
})
