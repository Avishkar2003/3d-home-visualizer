import { isRouteErrorResponse } from 'react-router'

export interface ErrorDescription {
  title: string
  message: string
  status?: number
  /** Technical details (stack, response body); shown in development builds only. */
  details?: string
}

const CHUNK_LOAD_ERROR =
  /Failed to fetch dynamically imported module|Importing a module script failed|error loading dynamically imported module/i

/** Turns anything thrown during routing/rendering into user-facing copy. */
export function describeError(error: unknown): ErrorDescription {
  if (isRouteErrorResponse(error)) {
    if (error.status === 404) {
      return {
        status: 404,
        title: 'Page not found',
        message: "We couldn't find the page you were looking for.",
      }
    }
    return {
      status: error.status,
      title: `${error.status} ${error.statusText}`.trim(),
      message: 'The request could not be completed. Please try again.',
      ...(typeof error.data === 'string' ? { details: error.data } : {}),
    }
  }

  if (error instanceof Error) {
    if (CHUNK_LOAD_ERROR.test(error.message)) {
      return {
        title: 'A new version is available',
        message:
          'Part of the app failed to load, usually because SpacePlanner was just updated. Reload to get the latest version.',
        details: error.message,
      }
    }
    return {
      title: 'Something went wrong',
      message: 'An unexpected error occurred. Reload the page to try again.',
      details: error.stack ?? error.message,
    }
  }

  return {
    title: 'Something went wrong',
    message: 'An unexpected error occurred. Reload the page to try again.',
    ...(typeof error === 'string' ? { details: error } : {}),
  }
}
