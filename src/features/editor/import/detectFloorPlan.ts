/**
 * Finds the walls, doors and windows of a floor plan drawing, in image pixels.
 *
 * Works on plans whose walls are drawn as solid dark bands (the usual style
 * for architectural plans and most floor plan images), running horizontally
 * or vertically:
 *
 * 1. "Ink" = dark, neutral pixels (coloured dimension lines are ignored).
 * 2. The typical wall thickness is the most common width of long ink bands.
 * 3. A morphological opening with a square slightly smaller than a wall
 *    removes thin strokes (text, door arcs, dimension lines, window panes),
 *    leaving only the walls.
 * 4. Long horizontal/vertical runs of what's left are grouped into wall
 *    segments; nearly aligned segments share a line and ends that touch a
 *    crossing wall are joined to its centreline.
 * 5. Gaps along a wall line are door or window candidates: lines drawn
 *    across the gap mean a window, a swing arc beside it means a door.
 *
 * Everything here is pure and works in pixels; turning a detection into
 * plan data with a real-world scale happens in `buildImportedPlan`.
 */

export interface PixelImage {
  width: number
  height: number
  /** RGBA, 4 bytes per pixel (the layout of the DOM's `ImageData`). */
  data: Uint8ClampedArray
}

export type Axis = 'h' | 'v'

export interface WallSegment {
  axis: Axis
  /** Centreline across the wall: y for horizontal walls, x for vertical ones. */
  pos: number
  /** Outer faces along the wall (from < to). */
  from: number
  to: number
  /** Centreline ends: the centre of the wall it joins, or the face for a free end. */
  start: number
  end: number
  startJoined: boolean
  endJoined: boolean
  thickness: number
}

/** What a gap ends at: another segment on the same line, or a crossing wall. */
export type GapEnd = { kind: 'segment'; index: number } | { kind: 'wall'; index: number }

export interface GapCandidate {
  axis: Axis
  pos: number
  /** Faces on either side of the gap (from < to). */
  from: number
  to: number
  low: GapEnd
  high: GapEnd
  /** Share of the gap with lines drawn inside the wall band (windows are drawn this way). */
  fill: number
  /** How well a door symbol (leaf + quarter-circle swing) matches beside the gap, 0..1. */
  door: number
  /** Best matching door symbol: two leaves meeting in the middle. */
  double: boolean
  /** Side the door swings to: +1 = towards +y (horizontal walls) or +x (vertical walls). */
  swing: 1 | -1
  /** The (single) door is hinged at the `from` end of the gap. */
  hingeAtFrom: boolean
}

export interface DetectionBounds {
  minX: number
  minY: number
  maxX: number
  maxY: number
}

export interface FloorPlanDetection {
  width: number
  height: number
  segments: WallSegment[]
  gaps: GapCandidate[]
  /** Outer faces of all walls: the house's bounding box, or null if no walls were found. */
  bounds: DetectionBounds | null
  /** Typical wall thickness (px). */
  wallThickness: number
}

/** Coloured pixels (e.g. blue dimension lines) aren't treated as wall ink. */
const MAX_INK_CHROMA = 70
/** How much darker than the paper a pixel must be to count as drawn on. */
const MARK_CONTRAST = 35

// ---------------------------------------------------------------------------
// Pixel classification
// ---------------------------------------------------------------------------

interface Planes {
  lum: Uint8Array
  chroma: Uint8Array
}

function toPlanes({ width, height, data }: PixelImage): Planes {
  const n = width * height
  const lum = new Uint8Array(n)
  const chroma = new Uint8Array(n)
  for (let i = 0; i < n; i += 1) {
    const o = i * 4
    // Transparent areas count as white paper.
    const alpha = (data[o + 3] ?? 255) / 255
    const r = (data[o] ?? 0) * alpha + 255 * (1 - alpha)
    const g = (data[o + 1] ?? 0) * alpha + 255 * (1 - alpha)
    const b = (data[o + 2] ?? 0) * alpha + 255 * (1 - alpha)
    lum[i] = Math.round(0.299 * r + 0.587 * g + 0.114 * b)
    chroma[i] = Math.round(Math.max(r, g, b) - Math.min(r, g, b))
  }
  return { lum, chroma }
}

function histogram(values: Uint8Array): Float64Array {
  const counts = new Float64Array(256)
  for (const value of values) counts[value] = (counts[value] ?? 0) + 1
  return counts
}

/** The paper colour: the most common light luminance. */
function paperLevel(counts: Float64Array): number {
  let best = 255
  for (let level = 128; level < 256; level += 1) {
    if ((counts[level] ?? 0) > (counts[best] ?? 0)) best = level
  }
  return best
}

/** Otsu's threshold between ink and paper, kept within sensible limits. */
function inkThreshold(counts: Float64Array, paper: number): number {
  let total = 0
  let sum = 0
  for (let level = 0; level < 256; level += 1) {
    total += counts[level] ?? 0
    sum += level * (counts[level] ?? 0)
  }
  let weightBelow = 0
  let sumBelow = 0
  let best = { level: 128, variance: -1 }
  for (let level = 0; level < 256; level += 1) {
    weightBelow += counts[level] ?? 0
    if (weightBelow === 0) continue
    const weightAbove = total - weightBelow
    if (weightAbove === 0) break
    sumBelow += level * (counts[level] ?? 0)
    const meanBelow = sumBelow / weightBelow
    const meanAbove = (sum - sumBelow) / weightAbove
    const variance = weightBelow * weightAbove * (meanBelow - meanAbove) ** 2
    if (variance > best.variance) best = { level, variance }
  }
  return Math.max(60, Math.min(best.level, paper - 50, 170))
}

// ---------------------------------------------------------------------------
// Wall thickness and the wall mask
// ---------------------------------------------------------------------------

/** For every pixel, the length of the run of set pixels it belongs to, horizontally or vertically. */
function runLengths(mask: Uint8Array, width: number, height: number, axis: Axis): Uint16Array {
  const out = new Uint16Array(mask.length)
  const lines = axis === 'h' ? height : width
  const span = axis === 'h' ? width : height
  const index =
    axis === 'h'
      ? (line: number, i: number) => line * width + i
      : (line: number, i: number) => i * width + line
  for (let line = 0; line < lines; line += 1) {
    let i = 0
    while (i < span) {
      if (!mask[index(line, i)]) {
        i += 1
        continue
      }
      let j = i
      while (j < span && mask[index(line, j)]) j += 1
      const run = Math.min(j - i, 65535)
      for (let k = i; k < j; k += 1) out[index(line, k)] = run
      i = j
    }
  }
  return out
}

/**
 * The most common width of long ink bands. Pixels on long horizontal runs
 * vote with their vertical run length and vice versa; walls are long bands
 * of one width, so they dominate. Returns 0 if there are no bands.
 */
export function estimateWallThickness(ink: Uint8Array, width: number, height: number): number {
  const shortSide = Math.min(width, height)
  const maxThickness = Math.max(6, Math.round(shortSide * 0.06))
  const longRun = Math.max(10, Math.round(shortSide * 0.04))
  const horizontal = runLengths(ink, width, height, 'h')
  const vertical = runLengths(ink, width, height, 'v')
  const votes = new Float64Array(maxThickness + 1)
  for (let i = 0; i < ink.length; i += 1) {
    if (!ink[i]) continue
    const h = horizontal[i] ?? 0
    const v = vertical[i] ?? 0
    if (h >= longRun && v <= maxThickness) votes[v] = (votes[v] ?? 0) + 1
    if (v >= longRun && h <= maxThickness) votes[h] = (votes[h] ?? 0) + 1
  }
  // Single-pixel lines are never walls; two-pixel ones only when nothing thicker is drawn.
  let best = 0
  let bestScore = 0
  for (let t = 2; t <= maxThickness; t += 1) {
    const score = (votes[t] ?? 0) * (t === 2 ? 0.5 : 1)
    if (score > bestScore) {
      best = t
      bestScore = score
    }
  }
  return bestScore >= longRun * 2 ? best : 0
}

/**
 * Morphological opening with a k×k square: keeps only pixels covered by a
 * fully set k×k square, which erases strokes thinner than k. O(pixels).
 */
export function openSquare(mask: Uint8Array, width: number, height: number, k: number): Uint8Array {
  // Largest set square with its bottom-right corner at each pixel.
  const square = new Uint16Array(mask.length)
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const i = y * width + x
      if (!mask[i]) continue
      const left = x > 0 ? (square[i - 1] ?? 0) : 0
      const up = y > 0 ? (square[i - width] ?? 0) : 0
      const diagonal = x > 0 && y > 0 ? (square[i - width - 1] ?? 0) : 0
      square[i] = Math.min(left, up, diagonal) + 1
    }
  }
  // Pixel (x, y) is kept if any k-square ends in [x, x+k-1] × [y, y+k-1]:
  // a box sum over the "square ends here" map, via a summed-area table.
  const stride = width + 1
  const table = new Int32Array(stride * (height + 1))
  for (let y = 0; y < height; y += 1) {
    let rowSum = 0
    for (let x = 0; x < width; x += 1) {
      rowSum += (square[y * width + x] ?? 0) >= k ? 1 : 0
      table[(y + 1) * stride + x + 1] = (table[y * stride + x + 1] ?? 0) + rowSum
    }
  }
  const out = new Uint8Array(mask.length)
  for (let y = 0; y < height; y += 1) {
    const y1 = Math.min(height, y + k)
    for (let x = 0; x < width; x += 1) {
      if (!mask[y * width + x]) continue
      const x1 = Math.min(width, x + k)
      const sum =
        (table[y1 * stride + x1] ?? 0) -
        (table[y * stride + x1] ?? 0) -
        (table[y1 * stride + x] ?? 0) +
        (table[y * stride + x] ?? 0)
      if (sum > 0) out[y * width + x] = 1
    }
  }
  return out
}

// ---------------------------------------------------------------------------
// Segments
// ---------------------------------------------------------------------------

interface Run {
  line: number
  from: number
  to: number
}

function find(parent: Int32Array, i: number): number {
  let root = i
  while (parent[root] !== root) root = parent[root] ?? root
  let node = i
  while (parent[node] !== root) {
    const next = parent[node] ?? root
    parent[node] = root
    node = next
  }
  return root
}

function union(parent: Int32Array, a: number, b: number): void {
  const ra = find(parent, a)
  const rb = find(parent, b)
  if (ra !== rb) parent[Math.max(ra, rb)] = Math.min(ra, rb)
}

/**
 * Groups runs of at least `minRun` set pixels along `axis` into bands: runs
 * on neighbouring lines that overlap belong to the same wall segment.
 */
function bands(mask: Uint8Array, width: number, height: number, axis: Axis, minRun: number) {
  const lines = axis === 'h' ? height : width
  const span = axis === 'h' ? width : height
  const at =
    axis === 'h'
      ? (line: number, i: number) => mask[line * width + i]
      : (line: number, i: number) => mask[i * width + line]
  const runs: Run[] = []
  const firstRunOfLine: number[] = []
  for (let line = 0; line < lines; line += 1) {
    firstRunOfLine.push(runs.length)
    let i = 0
    while (i < span) {
      if (!at(line, i)) {
        i += 1
        continue
      }
      let j = i
      while (j < span && at(line, j)) j += 1
      if (j - i >= minRun) runs.push({ line, from: i, to: j })
      i = j
    }
  }
  firstRunOfLine.push(runs.length)

  const parent = new Int32Array(runs.length).map((_, i) => i)
  for (let line = 1; line < lines; line += 1) {
    let a = firstRunOfLine[line - 1] ?? 0
    const aEnd = firstRunOfLine[line] ?? 0
    let b = aEnd
    const bEnd = firstRunOfLine[line + 1] ?? 0
    while (a < aEnd && b < bEnd) {
      const ra = runs[a] as Run
      const rb = runs[b] as Run
      if (ra.from < rb.to && rb.from < ra.to) union(parent, a, b)
      if (ra.to < rb.to) a += 1
      else b += 1
    }
  }

  const groups = new Map<number, { from: number; to: number; pixels: number; weighted: number }>()
  runs.forEach((run, i) => {
    const root = find(parent, i)
    const length = run.to - run.from
    const group = groups.get(root)
    if (group) {
      group.from = Math.min(group.from, run.from)
      group.to = Math.max(group.to, run.to)
      group.pixels += length
      group.weighted += (run.line + 0.5) * length
    } else {
      groups.set(root, {
        from: run.from,
        to: run.to,
        pixels: length,
        weighted: (run.line + 0.5) * length,
      })
    }
  })
  return [...groups.values()].map((group): WallSegment => ({
    axis,
    pos: group.weighted / group.pixels,
    from: group.from,
    to: group.to,
    start: group.from,
    end: group.to,
    startJoined: false,
    endJoined: false,
    thickness: group.pixels / (group.to - group.from),
  }))
}

/** Puts nearly aligned segments on exactly the same line (length-weighted). */
function alignLines(segments: WallSegment[], tolerance: number): void {
  for (const axis of ['h', 'v'] as const) {
    const sorted = segments.filter((s) => s.axis === axis).sort((a, b) => a.pos - b.pos)
    let cluster: WallSegment[] = []
    const flush = () => {
      if (cluster.length === 0) return
      let weight = 0
      let sum = 0
      for (const s of cluster) {
        weight += s.to - s.from
        sum += s.pos * (s.to - s.from)
      }
      for (const s of cluster) s.pos = sum / weight
      cluster = []
    }
    for (const segment of sorted) {
      const last = cluster.at(-1)
      if (last && segment.pos - last.pos > tolerance) flush()
      cluster.push(segment)
    }
    flush()
  }
}

/** Whether crossing segment `p` spans the line of `s` (within `tolerance`). */
function crossesLine(p: WallSegment, s: WallSegment, tolerance: number): boolean {
  return p.axis !== s.axis && p.from - tolerance <= s.pos && s.pos <= p.to + tolerance
}

/** Joins segment ends that touch a crossing wall to that wall's centreline. */
function joinEnds(segments: WallSegment[], tolerance: number): void {
  for (const s of segments) {
    for (const which of ['start', 'end'] as const) {
      const face = which === 'start' ? s.from : s.to
      let best: { pos: number; distance: number } | null = null
      for (const p of segments) {
        if (!crossesLine(p, s, tolerance)) continue
        const distance = Math.abs(p.pos - face)
        if (distance <= p.thickness / 2 + tolerance && distance < (best?.distance ?? Infinity)) {
          best = { pos: p.pos, distance }
        }
      }
      if (!best) continue
      if (which === 'start') {
        s.start = best.pos
        s.startJoined = true
      } else {
        s.end = best.pos
        s.endJoined = true
      }
    }
  }
}

function faceRect(s: WallSegment) {
  const half = s.thickness / 2
  return s.axis === 'h'
    ? { minX: s.from, maxX: s.to, minY: s.pos - half, maxY: s.pos + half }
    : { minX: s.pos - half, maxX: s.pos + half, minY: s.from, maxY: s.to }
}

/**
 * Keeps the main structure: the connected group of walls with the most total
 * length, plus long walls inside it. Drops stray marks such as logos, a
 * north arrow, title blocks or bold text.
 */
function mainStructure(segments: WallSegment[], tolerance: number, maxGap: number): WallSegment[] {
  const parent = new Int32Array(segments.length).map((_, i) => i)
  const rects = segments.map(faceRect)
  for (let i = 0; i < segments.length; i += 1) {
    const a = segments[i] as WallSegment
    const ra = rects[i] as DetectionBounds
    for (let j = i + 1; j < segments.length; j += 1) {
      const b = segments[j] as WallSegment
      const rb = rects[j] as DetectionBounds
      const touching =
        ra.minX - tolerance <= rb.maxX &&
        rb.minX - tolerance <= ra.maxX &&
        ra.minY - tolerance <= rb.maxY &&
        rb.minY - tolerance <= ra.maxY
      // Pieces of one wall separated by a door or window gap.
      const sameLine =
        a.axis === b.axis &&
        Math.abs(a.pos - b.pos) < 1e-6 &&
        Math.max(a.from, b.from) - Math.min(a.to, b.to) <= maxGap
      if (touching || sameLine) union(parent, i, j)
    }
  }
  const totals = new Map<number, number>()
  segments.forEach((s, i) => {
    const root = find(parent, i)
    totals.set(root, (totals.get(root) ?? 0) + s.to - s.from)
  })
  let main = -1
  let mainLength = 0
  for (const [root, total] of totals) {
    if (total > mainLength) {
      main = root
      mainLength = total
    }
  }
  if (main < 0) return []
  const bounds = unionBounds(segments.filter((_, i) => find(parent, i) === main))
  return segments.filter((s, i) => {
    if (find(parent, i) === main) return true
    if (!bounds) return false
    const r = faceRect(s)
    const inside =
      r.minX >= bounds.minX &&
      r.maxX <= bounds.maxX &&
      r.minY >= bounds.minY &&
      r.maxY <= bounds.maxY
    return inside && s.to - s.from >= s.thickness * 8
  })
}

function unionBounds(segments: readonly WallSegment[]): DetectionBounds | null {
  if (segments.length === 0) return null
  const bounds = { minX: Infinity, minY: Infinity, maxX: -Infinity, maxY: -Infinity }
  for (const s of segments) {
    const r = faceRect(s)
    bounds.minX = Math.min(bounds.minX, r.minX)
    bounds.minY = Math.min(bounds.minY, r.minY)
    bounds.maxX = Math.max(bounds.maxX, r.maxX)
    bounds.maxY = Math.max(bounds.maxY, r.maxY)
  }
  return bounds
}

// ---------------------------------------------------------------------------
// Gaps (door and window candidates)
// ---------------------------------------------------------------------------

interface GapContext {
  width: number
  height: number
  /** Anything drawn on the paper (incl. light grey and coloured lines). */
  marks: Uint8Array
  /** `marks` grown by one pixel, for tolerant matching of thin curves. */
  nearMarks: Uint8Array
}

/** 1 = drawn, 0 = blank, -1 = can't tell (off the image, or on a wall line). */
type Probe = (along: number, across: number) => 1 | 0 | -1

/** Reads a mask in wall-relative coordinates: `along` the wall line, `across` it. */
function probe(
  axis: Axis,
  width: number,
  height: number,
  mask: Uint8Array,
  skip?: Uint8Array,
): Probe {
  return (along, across) => {
    const x = Math.floor(axis === 'h' ? along : across)
    const y = Math.floor(axis === 'h' ? across : along)
    if (x < 0 || y < 0 || x >= width || y >= height) return -1
    const i = y * width + x
    if (skip?.[i] === 1) return -1
    return mask[i] === 1 ? 1 : 0
  }
}

/** Grows a mask by one pixel in every direction (3×3). */
function dilate(mask: Uint8Array, width: number, height: number): Uint8Array {
  const out = new Uint8Array(mask.length)
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      if (!mask[y * width + x]) continue
      for (let dy = -1; dy <= 1; dy += 1) {
        const yy = y + dy
        if (yy < 0 || yy >= height) continue
        out.fill(1, yy * width + Math.max(0, x - 1), yy * width + Math.min(width, x + 2))
      }
    }
  }
  return out
}

interface Arc {
  /** Hinge (arc centre) along the wall line. */
  hinge: number
  /** Direction along the wall from the hinge towards the latch. */
  toward: 1 | -1
  radius: number
}

/**
 * Share of sample points along quarter-circle door swings (from the latch on
 * the wall line round to the open leaf) that have something drawn on them.
 * Points that can't be judged are skipped; null if too few are left.
 */
function arcMatch(
  at: Probe,
  pos: number,
  half: number,
  swing: 1 | -1,
  arcs: readonly Arc[],
): number | null {
  let total = 0
  let samples = 0
  let hits = 0
  for (const { hinge, toward, radius } of arcs) {
    const steps = Math.max(10, Math.ceil(radius * 1.6))
    for (let i = 0; i <= steps; i += 1) {
      const angle = (i / steps) * (Math.PI / 2)
      const offset = radius * Math.sin(angle)
      if (offset < half + 1.5) continue // inside the wall band
      total += 1
      const value = at(hinge + toward * radius * Math.cos(angle), pos + swing * offset)
      if (value < 0) continue
      samples += 1
      hits += value
    }
  }
  return samples >= 6 && samples >= total * 0.5 ? hits / samples : null
}

/** Inclusive numeric range in `step`s. */
function range(from: number, to: number, step: number): number[] {
  const values: number[] = []
  for (let v = from; v <= to + 1e-9; v += step) values.push(v)
  return values
}

type GapGeometry = Pick<GapCandidate, 'axis' | 'pos' | 'from' | 'to' | 'low' | 'high'> & {
  thickness: number
}

/** Measures what's drawn in and around a gap (see `GapCandidate`). */
function describeGap(
  gap: GapGeometry,
  context: GapContext,
  lineMask: Uint8Array,
): Pick<GapCandidate, 'fill' | 'door' | 'double' | 'swing' | 'hingeAtFrom'> {
  const { axis, pos, from, to, thickness } = gap
  const { width: imageWidth, height: imageHeight } = context
  const mark = probe(axis, imageWidth, imageHeight, context.marks)
  const near = probe(axis, imageWidth, imageHeight, context.nearMarks, lineMask)
  const half = thickness / 2
  const start = Math.ceil(from)
  const stop = Math.floor(to)
  const length = Math.max(1, stop - start)

  // Lines inside the wall band across most of the gap: a window (or a door's threshold).
  let filled = 0
  for (let a = start; a < stop; a += 1) {
    for (let c = Math.ceil(pos - half + 0.5); c < pos + half - 0.5; c += 1) {
      if (mark(a + 0.5, c + 0.5) === 1) {
        filled += 1
        break
      }
    }
  }

  // Door symbols vary: the hinge may sit a little inside the opening and the
  // leaf may be narrower than the gap, so a range of arcs is tried and the
  // best match counts. Text inside the swing (e.g. "Door") doesn't matter.
  const w = to - from
  const step = Math.max(1, w / 24)
  let best = { door: 0, double: false, swing: 1 as 1 | -1, hingeAtFrom: true }
  for (const swing of [1, -1] as const) {
    for (const hingeAtFrom of [true, false]) {
      for (const inset of range(0, w * 0.35, step)) {
        const span = w - inset
        for (const radius of range(
          Math.max(w * 0.55, span - w * 0.25),
          Math.min(w * 1.1, span + w * 0.1),
          step,
        )) {
          const hinge = hingeAtFrom ? from + inset : to - inset
          const score = arcMatch(near, pos, half, swing, [
            { hinge, toward: hingeAtFrom ? 1 : -1, radius },
          ])
          if (score !== null && score > best.door)
            best = { door: score, double: false, swing, hingeAtFrom }
        }
      }
    }
    // Double doors: two leaves meeting in the middle. They must win clearly,
    // since a single leaf's arc passes close to them as well.
    for (const inset of range(0, w * 0.15, step)) {
      const span = w / 2 - inset
      for (const radius of range(span - w * 0.12, span + w * 0.05, step)) {
        const arcs: Arc[] = [
          { hinge: from + inset, toward: 1, radius },
          { hinge: to - inset, toward: -1, radius },
        ]
        const score = arcMatch(near, pos, half, swing, arcs)
        if (score !== null && score > best.door + 0.1)
          best = { door: score, double: true, swing, hingeAtFrom: true }
      }
    }
  }
  return { fill: filled / length, ...best }
}

/** Marks the bands of all wall lines (including the gaps in them), padded by `pad`. */
function lineBands(
  width: number,
  height: number,
  items: readonly Pick<GapGeometry, 'axis' | 'pos' | 'from' | 'to' | 'thickness'>[],
  pad: number,
): Uint8Array {
  const mask = new Uint8Array(width * height)
  for (const item of items) {
    const half = item.thickness / 2 + pad
    const a0 = Math.floor(item.from - pad)
    const a1 = Math.ceil(item.to + pad)
    const c0 = Math.floor(item.pos - half)
    const c1 = Math.ceil(item.pos + half)
    const [x0, x1, y0, y1] = item.axis === 'h' ? [a0, a1, c0, c1] : [c0, c1, a0, a1]
    for (let y = Math.max(0, y0); y < Math.min(height, y1); y += 1) {
      mask.fill(1, y * width + Math.max(0, x0), y * width + Math.min(width, x1))
    }
  }
  return mask
}

/**
 * Casts a ray from each free segment end along its line to the first thing it
 * meets: another piece of the same wall or a crossing wall. The space between
 * is a gap candidate.
 */
function findGaps(
  segments: readonly WallSegment[],
  tolerance: number,
  maxGap: number,
  context: GapContext,
): GapCandidate[] {
  const gaps: GapGeometry[] = []
  segments.forEach((s, index) => {
    for (const direction of [1, -1] as const) {
      const joined = direction === 1 ? s.endJoined : s.startJoined
      if (joined) continue
      const face = direction === 1 ? s.to : s.from
      let best: { distance: number; end: GapEnd; face: number } | null = null
      segments.forEach((other, otherIndex) => {
        if (otherIndex === index) return
        let otherFace: number
        let end: GapEnd
        if (other.axis === s.axis) {
          if (Math.abs(other.pos - s.pos) > 1e-6) return
          otherFace = direction === 1 ? other.from : other.to
          end = { kind: 'segment', index: otherIndex }
        } else {
          if (!crossesLine(other, s, tolerance)) return
          otherFace = other.pos - (direction * other.thickness) / 2
          end = { kind: 'wall', index: otherIndex }
        }
        const distance = (otherFace - face) * direction
        if (distance < -tolerance || distance > maxGap) return
        // Prefer the crossing wall when it's (about) where the next piece starts.
        const better =
          !best ||
          distance < best.distance - 1e-6 ||
          (Math.abs(distance - best.distance) <= tolerance && end.kind === 'wall')
        if (better) best = { distance, end, face: otherFace }
      })
      const found = best as { distance: number; end: GapEnd; face: number } | null
      if (!found || found.distance <= 0.5) continue
      // A gap between two pieces of one wall is recorded once, from its low side.
      if (direction === -1 && found.end.kind === 'segment') continue
      const self: GapEnd = { kind: 'segment', index }
      gaps.push({
        axis: s.axis,
        pos: s.pos,
        from: direction === 1 ? face : found.face,
        to: direction === 1 ? found.face : face,
        low: direction === 1 ? self : found.end,
        high: direction === 1 ? found.end : self,
        thickness: s.thickness,
      })
    }
  })
  const lineMask = lineBands(context.width, context.height, [...segments, ...gaps], 2)
  return gaps.map(({ thickness, ...gap }) => ({
    ...gap,
    ...describeGap({ ...gap, thickness }, context, lineMask),
  }))
}

// ---------------------------------------------------------------------------
// Entry point
// ---------------------------------------------------------------------------

export function detectFloorPlan(image: PixelImage): FloorPlanDetection {
  const { width, height } = image
  const empty: FloorPlanDetection = {
    width,
    height,
    segments: [],
    gaps: [],
    bounds: null,
    wallThickness: 0,
  }
  if (width < 8 || height < 8) return empty

  const { lum, chroma } = toPlanes(image)
  const counts = histogram(lum)
  const paper = paperLevel(counts)
  const threshold = inkThreshold(counts, paper)
  const ink = new Uint8Array(lum.length)
  const marks = new Uint8Array(lum.length)
  for (let i = 0; i < lum.length; i += 1) {
    const l = lum[i] ?? 255
    const c = chroma[i] ?? 0
    if (l < threshold && c <= MAX_INK_CHROMA) ink[i] = 1
    if (l < paper - MARK_CONTRAST || c > 60) marks[i] = 1
  }

  const thickness = estimateWallThickness(ink, width, height)
  if (thickness === 0) return empty
  // Interior walls are often thinner than the outer ones, so the kernel is
  // about half the typical wall: thin strokes still vanish, thin walls stay.
  const kernel = Math.max(2, Math.round(thickness * 0.45))
  const walls = openSquare(ink, width, height, kernel)
  const minRun = Math.max(6, Math.round(thickness * 2.5))
  const tolerance = Math.max(1.5, thickness * 0.75)
  const maxGap = thickness * 40

  let segments = [
    ...bands(walls, width, height, 'h', minRun),
    ...bands(walls, width, height, 'v', minRun),
  ].filter((s) => s.thickness >= kernel * 0.8 && s.thickness <= thickness * 2.5)
  alignLines(segments, Math.max(1, thickness * 0.6))
  segments = mainStructure(segments, tolerance, maxGap)
  joinEnds(segments, tolerance)

  return {
    width,
    height,
    segments,
    gaps: findGaps(segments, tolerance, maxGap, {
      width,
      height,
      marks,
      nearMarks: dilate(marks, width, height),
    }),
    bounds: unionBounds(segments),
    wallThickness: thickness,
  }
}
