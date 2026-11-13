import '@testing-library/jest-dom/vitest'
import { cleanup, configure } from '@testing-library/react'
import { afterEach, vi } from 'vitest'

// Routes are lazy-loaded; under a full parallel run the first import of a
// chunk can take longer than Testing Library's 1 s default.
configure({ asyncUtilTimeout: 3000 })

/**
 * jsdom has no layout engine. This `matchMedia` evaluates min/max-width queries
 * against `window.innerWidth` (1024 by default; override with
 * `vi.stubGlobal('innerWidth', 800)`) and reports `false` for anything else.
 */
function matchesWidthQuery(query: string): boolean {
  const width = window.innerWidth
  const min = /\(min-width:\s*(\d+)px\)/.exec(query)?.[1]
  const max = /\(max-width:\s*(\d+)px\)/.exec(query)?.[1]
  if (min === undefined && max === undefined) return false
  if (min !== undefined && width < Number(min)) return false
  if (max !== undefined && width > Number(max)) return false
  return true
}

Object.defineProperty(window, 'matchMedia', {
  configurable: true,
  writable: true,
  value: (query: string) => ({
    matches: matchesWidthQuery(query),
    media: query,
    onchange: null,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
    addListener: vi.fn(),
    removeListener: vi.fn(),
    dispatchEvent: vi.fn(() => false),
  }),
})

// Used by Radix (tooltips, popovers) to measure elements.
class ResizeObserverStub {
  observe = vi.fn()
  unobserve = vi.fn()
  disconnect = vi.fn()
}
Object.defineProperty(window, 'ResizeObserver', {
  configurable: true,
  writable: true,
  value: ResizeObserverStub,
})

// React Router's <ScrollRestoration> calls this; jsdom only logs "not implemented".
Object.defineProperty(window, 'scrollTo', { configurable: true, writable: true, value: vi.fn() })

// Radix menus/selects use pointer capture and scrollIntoView, which jsdom lacks.
for (const method of [
  'hasPointerCapture',
  'setPointerCapture',
  'releasePointerCapture',
  'scrollIntoView',
] as const) {
  Object.defineProperty(Element.prototype, method, {
    configurable: true,
    writable: true,
    value: vi.fn(() => false),
  })
}

// jsdom has no 2D canvas and logs "not implemented" on getContext. Code that
// draws (textures, thumbnails, export) treats a null context as unavailable.
Object.defineProperty(HTMLCanvasElement.prototype, 'getContext', {
  configurable: true,
  writable: true,
  value: () => null,
})

afterEach(() => {
  cleanup()
  document.documentElement.className = ''
  document.documentElement.removeAttribute('style')
})
