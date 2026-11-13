/** Thrown when the browser offers no usable IndexedDB (blocked site data, some private modes). */
export class StorageUnavailableError extends Error {
  constructor(cause?: unknown) {
    super('Browser storage (IndexedDB) is unavailable.', { cause })
    this.name = 'StorageUnavailableError'
  }
}

export class ProjectNotFoundError extends Error {
  readonly projectId: string

  constructor(projectId: string) {
    super(`Project ${projectId} was not found.`)
    this.name = 'ProjectNotFoundError'
    this.projectId = projectId
  }
}

export interface StorageErrorDescription {
  title: string
  /** Safe to show to end users. */
  message: string
  /** Technical detail, shown in development builds only. */
  hint?: string
}

/** DOMExceptions and our own errors are identified by `name` (works across realms). */
function getErrorName(error: unknown): string | undefined {
  if (typeof error === 'object' && error !== null && 'name' in error) {
    return typeof error.name === 'string' ? error.name : undefined
  }
  return undefined
}

function getErrorMessage(error: unknown): string {
  return error instanceof Error ? error.message : ''
}

/** Turns storage failures into user-facing copy. */
export function describeStorageError(error: unknown): StorageErrorDescription {
  switch (getErrorName(error)) {
    case 'StorageUnavailableError':
    case 'InvalidStateError':
    case 'SecurityError':
      return {
        title: "Your browser can't save projects",
        message:
          'Site storage is blocked or unavailable. Leave private browsing, or allow site data for this site, then reload.',
        ...(getErrorMessage(error) ? { hint: getErrorMessage(error) } : {}),
      }
    case 'QuotaExceededError':
      return {
        title: 'Out of storage space',
        message:
          'Your browser has no space left for this site. Delete some projects or free up disk space.',
      }
    case 'ProjectNotFoundError':
    case 'NotFoundError':
      return {
        title: 'Project not found',
        message: 'This project no longer exists. It may have been deleted in another tab.',
      }
    case 'VersionError':
      return {
        title: 'Please reload',
        message: 'SpacePlanner was updated in another tab. Reload this page to continue.',
      }
  }

  return {
    title: 'Something went wrong',
    message: 'Please try again.',
    ...(getErrorMessage(error) ? { hint: getErrorMessage(error) } : {}),
  }
}
