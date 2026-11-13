import { describe, expect, it } from 'vitest'
import {
  describeStorageError,
  ProjectNotFoundError,
  StorageUnavailableError,
} from '@/lib/storage/errors'

function domError(name: string, message = '') {
  return new DOMException(message, name)
}

describe('describeStorageError', () => {
  it.each([
    [new StorageUnavailableError(), "Your browser can't save projects"],
    [domError('InvalidStateError'), "Your browser can't save projects"],
    [domError('SecurityError'), "Your browser can't save projects"],
    [domError('QuotaExceededError'), 'Out of storage space'],
    [new ProjectNotFoundError('p1'), 'Project not found'],
    [domError('NotFoundError'), 'Project not found'],
    [domError('VersionError'), 'Please reload'],
  ])('maps %s', (error, title) => {
    expect(describeStorageError(error).title).toBe(title)
  })

  it('falls back to a generic message and keeps the original as a hint', () => {
    expect(describeStorageError(new Error('boom'))).toEqual({
      title: 'Something went wrong',
      message: 'Please try again.',
      hint: 'boom',
    })
    expect(describeStorageError('weird')).not.toHaveProperty('hint')
  })

  it('remembers which project was missing', () => {
    expect(new ProjectNotFoundError('p9').projectId).toBe('p9')
  })
})
