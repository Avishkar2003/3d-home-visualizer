import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createAutoSaver } from '@/features/editor/hooks/autoSaver'

beforeEach(() => {
  vi.useFakeTimers()
})

afterEach(() => {
  vi.useRealTimers()
})

function setup(save = vi.fn(() => Promise.resolve())) {
  const onError = vi.fn()
  const saver = createAutoSaver({ save, delay: 1000, maxWait: 5000, onError })
  return { saver, save, onError }
}

describe('createAutoSaver', () => {
  it('saves once after edits stop', async () => {
    const { saver, save } = setup()
    saver.schedule()
    await vi.advanceTimersByTimeAsync(500)
    saver.schedule()
    await vi.advanceTimersByTimeAsync(999)
    expect(save).not.toHaveBeenCalled()
    await vi.advanceTimersByTimeAsync(1)
    expect(save).toHaveBeenCalledTimes(1)
  })

  it('saves at least every maxWait during continuous edits', async () => {
    const { saver, save } = setup()
    for (let elapsed = 0; elapsed < 5000; elapsed += 500) {
      saver.schedule()
      await vi.advanceTimersByTimeAsync(500)
    }
    expect(save).toHaveBeenCalledTimes(1)
  })

  it('flushes pending changes immediately', async () => {
    const { saver, save } = setup()
    saver.schedule()
    await saver.flush()
    expect(save).toHaveBeenCalledTimes(1)
    await saver.flush()
    expect(save).toHaveBeenCalledTimes(1) // nothing pending
  })

  it('never overlaps saves and re-saves changes made during a save', async () => {
    let finish: () => void = () => undefined
    const save = vi.fn(
      () =>
        new Promise<void>((resolve) => {
          finish = resolve
        }),
    )
    const { saver } = setup(save)

    saver.schedule()
    await vi.advanceTimersByTimeAsync(1000)
    expect(save).toHaveBeenCalledTimes(1)

    saver.schedule() // during the save
    await vi.advanceTimersByTimeAsync(2000)
    expect(save).toHaveBeenCalledTimes(1)

    finish()
    await vi.advanceTimersByTimeAsync(0)
    expect(save).toHaveBeenCalledTimes(2)
    finish()
  })

  it('reports failures and keeps working', async () => {
    const error = new Error('disk full')
    const save = vi.fn<() => Promise<void>>().mockRejectedValueOnce(error).mockResolvedValue()
    const { saver, onError } = setup(save)

    saver.schedule()
    await vi.advanceTimersByTimeAsync(1000)
    expect(onError).toHaveBeenCalledWith(error)

    saver.schedule()
    await vi.advanceTimersByTimeAsync(1000)
    expect(save).toHaveBeenCalledTimes(2)
  })

  it('does nothing after dispose', async () => {
    const { saver, save } = setup()
    saver.schedule()
    saver.dispose()
    await vi.advanceTimersByTimeAsync(10_000)
    saver.schedule()
    await saver.flush()
    expect(save).not.toHaveBeenCalled()
  })
})
