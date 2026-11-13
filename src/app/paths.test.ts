import { describe, expect, it } from 'vitest'
import { paths } from '@/app/paths'

describe('paths', () => {
  it('builds editor and share URLs', () => {
    expect(paths.editor('abc123')).toBe('/editor/abc123')
    expect(paths.view('abc123')).toBe('/view/abc123')
  })

  it('encodes unsafe characters in project IDs', () => {
    expect(paths.editor('a/b c')).toBe('/editor/a%2Fb%20c')
    expect(paths.view('?x#y')).toBe('/view/%3Fx%23y')
  })
})
