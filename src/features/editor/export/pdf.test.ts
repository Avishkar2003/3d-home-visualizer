/// <reference types="node" />
import { inflateSync } from 'node:zlib'
import { describe, expect, it } from 'vitest'
import { createImagePdf, deflate, rgbaToRgb } from '@/features/editor/export/pdf'

const decoder = new TextDecoder('latin1')

describe('createImagePdf', () => {
  const image = { width: 2, height: 1, data: new Uint8Array([1, 2, 3, 4, 5]) }
  const pdf = createImagePdf([{ width: 595.28, height: 841.89, image }], {
    title: 'Plan · Küche',
    created: new Date('2026-11-13T10:00:00Z'),
  })
  const text = decoder.decode(pdf)

  it('writes a well-formed single-page PDF', () => {
    expect(text.startsWith('%PDF-1.4')).toBe(true)
    expect(text.trimEnd().endsWith('%%EOF')).toBe(true)
    expect(text).toContain('/Type /Pages /Kids [4 0 R] /Count 1')
    expect(text).toContain('/MediaBox [0 0 595.28 841.89]')
    expect(text).toContain('/Width 2 /Height 1 /ColorSpace /DeviceRGB')
    expect(text).toContain('/CreationDate (D:20261113100000Z)')
  })

  it('points every xref entry at its object', () => {
    const start = Number(/startxref\n(\d+)/.exec(text)?.[1])
    expect(text.slice(start, start + 4)).toBe('xref')
    const entries = text.slice(start).split('\r\n').slice(1, -1)
    entries.forEach((entry, i) => {
      const offset = Number(entry.slice(-18, -8).trim() || entry.slice(0, 10))
      expect(text.slice(offset, offset + `${i + 1} 0 obj`.length)).toBe(`${i + 1} 0 obj`)
    })
  })

  it('encodes the title as Unicode', () => {
    expect(text).toContain('/Title <FEFF0050006C0061006E')
  })
})

describe('deflate and pixels', () => {
  it('compresses with zlib (FlateDecode)', async () => {
    const bytes = new Uint8Array(1000).fill(7)
    const compressed = await deflate(bytes)
    expect(compressed.length).toBeLessThan(100)
    expect(new Uint8Array(inflateSync(compressed))).toEqual(bytes)
  })

  it('drops the alpha channel', () => {
    expect(rgbaToRgb(new Uint8ClampedArray([1, 2, 3, 255, 4, 5, 6, 0]))).toEqual(
      new Uint8Array([1, 2, 3, 4, 5, 6]),
    )
  })
})
