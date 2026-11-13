import { describe, expect, it } from 'vitest'
import { resolveTheme, themeFromHandle } from '@/app/theme/resolveTheme'

describe('themeFromHandle', () => {
  it.each([
    [{ theme: 'dark' }, 'dark'],
    [{ theme: 'light' }, 'light'],
    [{ theme: 'sepia' }, undefined],
    [{ other: true }, undefined],
    [undefined, undefined],
    [null, undefined],
    ['dark', undefined],
  ])('reads %j as %s', (handle, expected) => {
    expect(themeFromHandle(handle)).toBe(expected)
  })
})

describe('resolveTheme', () => {
  it('falls back to light when no route declares a theme', () => {
    expect(resolveTheme([undefined, {}, undefined])).toBe('light')
  })

  it('uses the deepest route that declares a theme', () => {
    expect(resolveTheme([{ theme: 'light' }, undefined, { theme: 'dark' }])).toBe('dark')
    expect(resolveTheme([{ theme: 'dark' }, { theme: 'light' }, undefined])).toBe('light')
  })

  it('honours a custom fallback', () => {
    expect(resolveTheme([], 'dark')).toBe('dark')
  })
})
