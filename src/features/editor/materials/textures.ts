/**
 * Surface materials for walls, floors and furniture. Textures are drawn
 * procedurally on a canvas at runtime (no image downloads), from a fixed seed
 * so they look the same every time.
 */

export type TextureKind = 'floor' | 'wall' | 'furniture'

type Draw = (ctx: CanvasRenderingContext2D, size: number, random: () => number) => void

export interface TextureDefinition {
  id: string
  name: string
  kinds: readonly TextureKind[]
  /** Representative colour: 2D plan fill and swatch placeholder. */
  baseColor: string
  /**
   * The chosen colour tints this texture (it's a light detail pattern). Other
   * textures keep their own colours.
   */
  tintable: boolean
  /** Real-world size of one texture tile, meters. */
  tileSize: number
  roughness: number
  draw: Draw
}

// ---- Drawing helpers ----

/** Deterministic PRNG (mulberry32). */
export function seededRandom(seed: number): () => number {
  let state = seed >>> 0
  return () => {
    state = (state + 0x6d2b79f5) >>> 0
    let t = state
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

function hexToRgb(hex: string): [number, number, number] {
  const value = Number.parseInt(hex.slice(1), 16)
  return [(value >> 16) & 255, (value >> 8) & 255, value & 255]
}

/** `hex` lightened (amount > 0) or darkened (amount < 0) by a fraction. */
export function shade(hex: string, amount: number): string {
  const [r, g, b] = hexToRgb(hex)
  const mix = (c: number) =>
    Math.round(amount >= 0 ? c + (255 - c) * amount : c * (1 + amount))
      .toString(16)
      .padStart(2, '0')
  return `#${mix(r)}${mix(g)}${mix(b)}`
}

/** Component-wise multiply of two colours (how a tint combines with a texture). */
export function multiplyColors(a: string, b: string): string {
  const [ar, ag, ab] = hexToRgb(a)
  const [br, bg, bb] = hexToRgb(b)
  const mix = (x: number, y: number) =>
    Math.round((x * y) / 255)
      .toString(16)
      .padStart(2, '0')
  return `#${mix(ar, br)}${mix(ag, bg)}${mix(ab, bb)}`
}

/** Speckles of light and dark for grain/roughness. */
function speckle(
  ctx: CanvasRenderingContext2D,
  size: number,
  random: () => number,
  density: number,
  alpha: number,
) {
  const count = Math.round(size * size * density)
  for (let i = 0; i < count; i += 1) {
    ctx.fillStyle = random() < 0.5 ? `rgba(0,0,0,${alpha})` : `rgba(255,255,255,${alpha})`
    ctx.fillRect(Math.floor(random() * size), Math.floor(random() * size), 1, 1)
  }
}

/** Soft blotches (concrete, plaster), wrapped so the tile stays seamless. */
function blotches(
  ctx: CanvasRenderingContext2D,
  size: number,
  random: () => number,
  count: number,
  alpha: number,
) {
  for (let i = 0; i < count; i += 1) {
    const x = random() * size
    const y = random() * size
    const r = size * (0.05 + random() * 0.15)
    const dark = random() < 0.5
    for (const dx of [-size, 0, size]) {
      for (const dy of [-size, 0, size]) {
        const g = ctx.createRadialGradient(x + dx, y + dy, 0, x + dx, y + dy, r)
        g.addColorStop(0, dark ? `rgba(0,0,0,${alpha})` : `rgba(255,255,255,${alpha})`)
        g.addColorStop(1, 'rgba(0,0,0,0)')
        ctx.fillStyle = g
        ctx.fillRect(x + dx - r, y + dy - r, r * 2, r * 2)
      }
    }
  }
}

/** One wooden board with grain lines, running along x (or y when `vertical`). */
function board(
  ctx: CanvasRenderingContext2D,
  random: () => number,
  x: number,
  y: number,
  w: number,
  h: number,
  color: string,
  vertical = false,
) {
  ctx.fillStyle = shade(color, (random() - 0.5) * 0.18)
  ctx.fillRect(x, y, w, h)
  const lines = 3 + Math.floor(random() * 4)
  ctx.lineWidth = 1
  for (let i = 0; i < lines; i += 1) {
    ctx.strokeStyle = `rgba(60, 35, 15, ${0.08 + random() * 0.12})`
    ctx.beginPath()
    const offset = random()
    const wave = 1 + random() * 2
    const phase = random() * Math.PI * 2
    const across = vertical ? w : h
    const length = vertical ? h : w
    for (let t = 0; t <= length; t += 4) {
      const c = across * offset + Math.sin((t / length) * Math.PI * 2 * wave + phase) * 2
      const px = vertical ? x + c : x + t
      const py = vertical ? y + t : y + c
      if (t === 0) ctx.moveTo(px, py)
      else ctx.lineTo(px, py)
    }
    ctx.stroke()
  }
  ctx.strokeStyle = 'rgba(30, 18, 8, 0.45)'
  ctx.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1)
}

/** Staggered planks running along x; each row has joints at a random offset. */
function planks(color: string, rows: number): Draw {
  return (ctx, size, random) => {
    const rowHeight = size / rows
    for (let row = 0; row < rows; row += 1) {
      const offset = Math.floor(random() * 4) * (size / 4)
      const y = row * rowHeight
      for (const start of [offset - size, offset - size / 2, offset, offset + size / 2]) {
        board(ctx, random, start, y, size / 2, rowHeight, color)
      }
    }
    speckle(ctx, size, random, 0.04, 0.05)
  }
}

/** Square tiles with grout lines. */
function tiles(color: string, perSide: number, grout: string, variation: number): Draw {
  return (ctx, size, random) => {
    const step = size / perSide
    ctx.fillStyle = grout
    ctx.fillRect(0, 0, size, size)
    const gap = Math.max(2, size / 160)
    for (let i = 0; i < perSide; i += 1) {
      for (let j = 0; j < perSide; j += 1) {
        ctx.fillStyle = shade(color, (random() - 0.5) * variation)
        ctx.fillRect(i * step + gap / 2, j * step + gap / 2, step - gap, step - gap)
      }
    }
    speckle(ctx, size, random, 0.05, 0.04)
  }
}

// ---- Definitions ----

export const TEXTURES: readonly TextureDefinition[] = [
  {
    id: 'oak',
    name: 'Oak',
    kinds: ['floor', 'furniture'],
    baseColor: '#c8a165',
    tintable: false,
    tileSize: 1.2,
    roughness: 0.6,
    draw: planks('#c8a165', 8),
  },
  {
    id: 'walnut',
    name: 'Walnut',
    kinds: ['floor', 'furniture'],
    baseColor: '#6b4a32',
    tintable: false,
    tileSize: 1.2,
    roughness: 0.55,
    draw: planks('#6b4a32', 8),
  },
  {
    id: 'parquet',
    name: 'Parquet',
    kinds: ['floor'],
    baseColor: '#b98a5a',
    tintable: false,
    tileSize: 0.6,
    roughness: 0.5,
    draw: (ctx, size, random) => {
      // Basket weave: 2 × 2 squares of four slats, alternating direction.
      const half = size / 2
      const slat = half / 4
      for (let i = 0; i < 2; i += 1) {
        for (let j = 0; j < 2; j += 1) {
          const vertical = (i + j) % 2 === 1
          for (let k = 0; k < 4; k += 1) {
            if (vertical)
              board(ctx, random, i * half + k * slat, j * half, slat, half, '#b98a5a', true)
            else board(ctx, random, i * half, j * half + k * slat, half, slat, '#b98a5a')
          }
        }
      }
    },
  },
  {
    id: 'tiles',
    name: 'Ceramic tiles',
    kinds: ['floor', 'wall'],
    baseColor: '#f1f1ef',
    tintable: true,
    tileSize: 0.6,
    roughness: 0.25,
    draw: tiles('#f6f6f4', 2, '#c9c9c4', 0.04),
  },
  {
    id: 'stone-tiles',
    name: 'Stone tiles',
    kinds: ['floor'],
    baseColor: '#a8a29e',
    tintable: false,
    tileSize: 1.2,
    roughness: 0.6,
    draw: (ctx, size, random) => {
      tiles('#a8a29e', 2, '#78716c', 0.12)(ctx, size, random)
      blotches(ctx, size, random, 18, 0.06)
      speckle(ctx, size, random, 0.2, 0.06)
    },
  },
  {
    id: 'marble',
    name: 'Marble',
    kinds: ['floor', 'wall', 'furniture'],
    baseColor: '#eceae6',
    tintable: false,
    tileSize: 1,
    roughness: 0.15,
    draw: (ctx, size, random) => {
      ctx.fillStyle = '#eeece8'
      ctx.fillRect(0, 0, size, size)
      blotches(ctx, size, random, 10, 0.04)
      for (let v = 0; v < 7; v += 1) {
        let x = random() * size
        let y = random() * size
        let angle = random() * Math.PI * 2
        const alpha = 0.08 + random() * 0.18
        const width = 0.5 + random() * 1.5
        const points: [number, number][] = [[x, y]]
        for (let s = 0; s < 60; s += 1) {
          angle += (random() - 0.5) * 0.6
          x += Math.cos(angle) * size * 0.02
          y += Math.sin(angle) * size * 0.02
          points.push([x, y])
        }
        for (const dx of [-size, 0, size]) {
          for (const dy of [-size, 0, size]) {
            ctx.strokeStyle = `rgba(90, 90, 100, ${alpha})`
            ctx.lineWidth = width
            ctx.beginPath()
            points.forEach(([px, py], i) => {
              if (i === 0) ctx.moveTo(px + dx, py + dy)
              else ctx.lineTo(px + dx, py + dy)
            })
            ctx.stroke()
          }
        }
      }
    },
  },
  {
    id: 'concrete',
    name: 'Concrete',
    kinds: ['floor', 'wall'],
    baseColor: '#a3a3a3',
    tintable: false,
    tileSize: 2,
    roughness: 0.85,
    draw: (ctx, size, random) => {
      ctx.fillStyle = '#a3a3a3'
      ctx.fillRect(0, 0, size, size)
      blotches(ctx, size, random, 30, 0.07)
      speckle(ctx, size, random, 0.35, 0.08)
    },
  },
  {
    id: 'carpet',
    name: 'Carpet',
    kinds: ['floor'],
    baseColor: '#ebebeb',
    tintable: true,
    tileSize: 0.5,
    roughness: 1,
    draw: (ctx, size, random) => {
      ctx.fillStyle = '#ececec'
      ctx.fillRect(0, 0, size, size)
      speckle(ctx, size, random, 0.9, 0.08)
    },
  },
  {
    id: 'plaster',
    name: 'Plaster',
    kinds: ['wall'],
    baseColor: '#f4f4f2',
    tintable: true,
    tileSize: 1.5,
    roughness: 0.9,
    draw: (ctx, size, random) => {
      ctx.fillStyle = '#f6f6f4'
      ctx.fillRect(0, 0, size, size)
      blotches(ctx, size, random, 25, 0.035)
      speckle(ctx, size, random, 0.2, 0.035)
    },
  },
  {
    id: 'brick',
    name: 'Brick',
    kinds: ['wall'],
    baseColor: '#9c4a2f',
    tintable: false,
    tileSize: 0.9,
    roughness: 0.9,
    draw: (ctx, size, random) => {
      const courses = 12
      const perRow = 4
      const h = size / courses
      const w = size / perRow
      const mortar = Math.max(2, size / 90)
      ctx.fillStyle = '#d6cfc2'
      ctx.fillRect(0, 0, size, size)
      for (let row = 0; row < courses; row += 1) {
        const shift = row % 2 === 0 ? 0 : w / 2
        for (let col = -1; col < perRow; col += 1) {
          ctx.fillStyle = shade('#9c4a2f', (random() - 0.5) * 0.3)
          ctx.fillRect(col * w + shift + mortar / 2, row * h + mortar / 2, w - mortar, h - mortar)
        }
      }
      speckle(ctx, size, random, 0.15, 0.08)
    },
  },
  {
    id: 'stone',
    name: 'Stone',
    kinds: ['wall'],
    baseColor: '#8f8a80',
    tintable: false,
    tileSize: 1.2,
    roughness: 0.95,
    draw: (ctx, size, random) => {
      ctx.fillStyle = '#5f5a52'
      ctx.fillRect(0, 0, size, size)
      const rows = [0.18, 0.24, 0.16, 0.22, 0.2]
      let y = 0
      for (const fraction of rows) {
        const h = fraction * size
        let x = -random() * size * 0.2
        while (x < size) {
          const w = size * (0.15 + random() * 0.25)
          ctx.fillStyle = shade('#8f8a80', (random() - 0.5) * 0.35)
          const inset = size / 120
          for (const dx of [-size, 0, size]) {
            ctx.beginPath()
            ctx.roundRect(x + dx + inset, y + inset, w - inset * 2, h - inset * 2, size / 60)
            ctx.fill()
          }
          x += w
        }
        y += h
      }
      speckle(ctx, size, random, 0.25, 0.08)
    },
  },
  {
    id: 'wood-panel',
    name: 'Wood panels',
    kinds: ['wall'],
    baseColor: '#b08d64',
    tintable: false,
    tileSize: 1.2,
    roughness: 0.6,
    draw: (ctx, size, random) => {
      const boards = 10
      const w = size / boards
      for (let i = 0; i < boards; i += 1) board(ctx, random, i * w, 0, w, size, '#b08d64', true)
    },
  },
  {
    id: 'wallpaper',
    name: 'Striped wallpaper',
    kinds: ['wall'],
    baseColor: '#f2f2f2',
    tintable: true,
    tileSize: 0.5,
    roughness: 0.85,
    draw: (ctx, size) => {
      const stripes = 8
      const w = size / stripes
      for (let i = 0; i < stripes; i += 1) {
        ctx.fillStyle = i % 2 === 0 ? '#ffffff' : '#e4e4e4'
        ctx.fillRect(i * w, 0, w, size)
      }
      ctx.fillStyle = 'rgba(0,0,0,0.08)'
      for (let i = 0; i < stripes; i += 2) ctx.fillRect(i * w + w / 2 - 1, 0, 2, size)
    },
  },
  {
    id: 'fabric',
    name: 'Fabric',
    kinds: ['furniture'],
    baseColor: '#ededed',
    tintable: true,
    tileSize: 0.15,
    roughness: 1,
    draw: (ctx, size, random) => {
      ctx.fillStyle = '#efefef'
      ctx.fillRect(0, 0, size, size)
      const step = Math.max(2, size / 128)
      for (let i = 0; i < size; i += step) {
        ctx.fillStyle = `rgba(0,0,0,${0.05 + random() * 0.05})`
        ctx.fillRect(0, i, size, step / 2)
        ctx.fillStyle = `rgba(255,255,255,${0.05 + random() * 0.05})`
        ctx.fillRect(i, 0, step / 2, size)
      }
      speckle(ctx, size, random, 0.2, 0.06)
    },
  },
  {
    id: 'leather',
    name: 'Leather',
    kinds: ['furniture'],
    baseColor: '#e6e6e6',
    tintable: true,
    tileSize: 0.3,
    roughness: 0.5,
    draw: (ctx, size, random) => {
      ctx.fillStyle = '#e8e8e8'
      ctx.fillRect(0, 0, size, size)
      for (let i = 0; i < 900; i += 1) {
        const x = random() * size
        const y = random() * size
        const r = size * (0.004 + random() * 0.01)
        ctx.fillStyle = `rgba(0,0,0,${0.03 + random() * 0.05})`
        ctx.beginPath()
        ctx.arc(x, y, r, 0, Math.PI * 2)
        ctx.fill()
      }
      blotches(ctx, size, random, 12, 0.05)
    },
  },
]

const TEXTURES_BY_ID = new Map(TEXTURES.map((texture) => [texture.id, texture]))

export function getTexture(id: string | null | undefined): TextureDefinition | undefined {
  return id ? TEXTURES_BY_ID.get(id) : undefined
}

export function texturesFor(kind: TextureKind): TextureDefinition[] {
  return TEXTURES.filter((texture) => texture.kinds.includes(kind))
}

/** Whether `id` is a known texture that can be used on `kind` surfaces. */
export function isTextureFor(id: string, kind: TextureKind): boolean {
  return getTexture(id)?.kinds.includes(kind) ?? false
}

/**
 * The colour a surface appears as (2D plan, thumbnails): the chosen colour, the
 * texture's own colour, or the two multiplied for tintable textures.
 */
export function surfaceColor(color: string, textureId: string | null): string {
  const texture = getTexture(textureId)
  if (!texture) return color
  return texture.tintable ? multiplyColors(color, texture.baseColor) : texture.baseColor
}
