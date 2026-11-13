import { describe, expect, it } from 'vitest'
import { formatRelativeTime } from '@/lib/format'

const NOW = new Date('2026-06-15T12:00:00Z')
const SECOND = 1000
const MINUTE = 60 * SECOND
const HOUR = 60 * MINUTE
const DAY = 24 * HOUR

function ago(ms: number) {
  return formatRelativeTime(new Date(NOW.getTime() - ms), NOW, 'en-US')
}

describe('formatRelativeTime', () => {
  it.each([
    [10 * SECOND, 'just now'],
    [50 * SECOND, '1 minute ago'],
    [5 * MINUTE, '5 minutes ago'],
    [2 * HOUR, '2 hours ago'],
    [1 * DAY, 'yesterday'],
    [3 * DAY, '3 days ago'],
    [14 * DAY, '2 weeks ago'],
    [60 * DAY, '2 months ago'],
    [400 * DAY, 'last year'],
  ])('formats %d ms ago as "%s"', (ms, expected) => {
    expect(ago(ms)).toBe(expected)
  })

  it('handles future dates (clock skew)', () => {
    expect(formatRelativeTime(new Date(NOW.getTime() + 3 * HOUR), NOW, 'en-US')).toBe('in 3 hours')
  })
})
