import { describe, expect, it } from 'vitest'
import { describeError } from '@/app/pages/describeError'

/** Shape React Router uses for thrown responses (see `isRouteErrorResponse`). */
function routeErrorResponse(status: number, statusText: string, data: unknown = null) {
  return { status, statusText, internal: false, data }
}

describe('describeError', () => {
  it('describes a 404 response', () => {
    expect(describeError(routeErrorResponse(404, 'Not Found'))).toEqual({
      status: 404,
      title: 'Page not found',
      message: "We couldn't find the page you were looking for.",
    })
  })

  it('describes other HTTP responses with their status', () => {
    expect(describeError(routeErrorResponse(503, 'Service Unavailable', 'down'))).toMatchObject({
      status: 503,
      title: '503 Service Unavailable',
      details: 'down',
    })
  })

  it('recognises stale lazy chunks after a deploy', () => {
    const error = new TypeError(
      'Failed to fetch dynamically imported module: https://example.com/assets/x.js',
    )
    expect(describeError(error).title).toBe('A new version is available')
  })

  it('keeps the stack of unexpected errors as technical details', () => {
    const result = describeError(new Error('boom'))
    expect(result.title).toBe('Something went wrong')
    expect(result.details).toContain('boom')
  })

  it('handles non-Error throwables', () => {
    expect(describeError('plain string')).toMatchObject({ details: 'plain string' })
    expect(describeError({ weird: true })).not.toHaveProperty('details')
  })
})
