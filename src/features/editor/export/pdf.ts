/**
 * A minimal PDF writer: one full-page RGB image per page (Flate-compressed),
 * which is all a raster plan export needs. Avoids a ~300 kB PDF library.
 */

export interface PdfImage {
  width: number
  height: number
  /** RGB bytes compressed with zlib/deflate (see `deflate`). */
  data: Uint8Array
}

export interface PdfPage {
  /** Page size in points (1/72 inch). */
  width: number
  height: number
  image: PdfImage
}

const encoder = new TextEncoder()

/** A PDF text string that supports any Unicode (UTF-16BE hex). */
function pdfText(value: string): string {
  let hex = 'FEFF'
  for (let i = 0; i < value.length; i += 1) {
    hex += value.charCodeAt(i).toString(16).padStart(4, '0').toUpperCase()
  }
  return `<${hex}>`
}

function pdfDate(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0')
  return `(D:${date.getUTCFullYear()}${pad(date.getUTCMonth() + 1)}${pad(date.getUTCDate())}${pad(
    date.getUTCHours(),
  )}${pad(date.getUTCMinutes())}${pad(date.getUTCSeconds())}Z)`
}

const fmt = (n: number) => (Math.round(n * 100) / 100).toString()

export function createImagePdf(
  pages: readonly PdfPage[],
  { title = 'Floor plan', created = new Date() }: { title?: string; created?: Date } = {},
): Uint8Array {
  const chunks: Uint8Array[] = []
  const offsets: number[] = []
  let length = 0
  const write = (part: string | Uint8Array) => {
    const bytes = typeof part === 'string' ? encoder.encode(part) : part
    chunks.push(bytes)
    length += bytes.length
  }
  const object = (id: number, body: string | (() => void)) => {
    offsets[id] = length
    write(`${id} 0 obj\n`)
    if (typeof body === 'string') write(body)
    else body()
    write('\nendobj\n')
  }

  // Object numbers: 1 catalog, 2 pages, 3 info, then 3 per page (page, contents, image).
  const pageId = (i: number) => 4 + i * 3
  write('%PDF-1.4\n')
  write(new Uint8Array([0x25, 0xe2, 0xe3, 0xcf, 0xd3, 0x0a])) // binary marker comment

  object(1, '<< /Type /Catalog /Pages 2 0 R >>')
  object(
    2,
    `<< /Type /Pages /Kids [${pages.map((_, i) => `${pageId(i)} 0 R`).join(' ')}] /Count ${pages.length} >>`,
  )
  object(
    3,
    `<< /Title ${pdfText(title)} /Producer (SpacePlanner) /CreationDate ${pdfDate(created)} >>`,
  )
  pages.forEach((page, i) => {
    const id = pageId(i)
    const content = `q ${fmt(page.width)} 0 0 ${fmt(page.height)} 0 0 cm /Im0 Do Q`
    object(
      id,
      `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${fmt(page.width)} ${fmt(page.height)}] ` +
        `/Resources << /XObject << /Im0 ${id + 2} 0 R >> >> /Contents ${id + 1} 0 R >>`,
    )
    object(id + 1, `<< /Length ${content.length} >>\nstream\n${content}\nendstream`)
    object(id + 2, () => {
      write(
        `<< /Type /XObject /Subtype /Image /Width ${page.image.width} /Height ${page.image.height} ` +
          `/ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /FlateDecode /Length ${page.image.data.length} >>\nstream\n`,
      )
      write(page.image.data)
      write('\nendstream')
    })
  })

  const size = 4 + pages.length * 3
  const xref = length
  write(`xref\n0 ${size}\n0000000000 65535 f\r\n`)
  for (let id = 1; id < size; id += 1) {
    write(`${String(offsets[id] ?? 0).padStart(10, '0')} 00000 n\r\n`)
  }
  write(`trailer\n<< /Size ${size} /Root 1 0 R /Info 3 0 R >>\nstartxref\n${xref}\n%%EOF\n`)

  const result = new Uint8Array(length)
  let position = 0
  for (const chunk of chunks) {
    result.set(chunk, position)
    position += chunk.length
  }
  return result
}

/** zlib-compresses bytes with the browser's CompressionStream (what PDF's FlateDecode expects). */
export async function deflate(bytes: Uint8Array<ArrayBuffer>): Promise<Uint8Array> {
  const source = new ReadableStream<BufferSource>({
    start(controller) {
      controller.enqueue(bytes)
      controller.close()
    },
  })
  const compressed = source.pipeThrough(new CompressionStream('deflate'))
  return new Uint8Array(await new Response(compressed).arrayBuffer())
}

/** Drops the alpha channel of canvas pixels (RGBA → RGB). */
export function rgbaToRgb(rgba: Uint8ClampedArray): Uint8Array<ArrayBuffer> {
  const rgb = new Uint8Array((rgba.length / 4) * 3)
  for (let i = 0, j = 0; i < rgba.length; i += 4, j += 3) {
    rgb[j] = rgba[i] ?? 0
    rgb[j + 1] = rgba[i + 1] ?? 0
    rgb[j + 2] = rgba[i + 2] ?? 0
  }
  return rgb
}
