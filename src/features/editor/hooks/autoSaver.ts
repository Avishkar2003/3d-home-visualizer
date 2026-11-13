export interface AutoSaverOptions {
  /** Performs the save. Rejections are reported via `onError`. */
  save: () => Promise<void>
  /** Quiet period after the last change before saving (ms). */
  delay: number
  /** Upper bound between the first unsaved change and a save while edits keep coming (ms). */
  maxWait: number
  onError?: (error: unknown) => void
}

export interface AutoSaver {
  /** Call after every change. */
  schedule: () => void
  /** Saves now if anything is pending (or waits for an in-flight save). */
  flush: () => Promise<void>
  /** Cancels timers; pending changes are not saved. */
  dispose: () => void
}

/**
 * Debounced saving with a maximum wait: saves `delay` ms after edits stop, but
 * never later than `maxWait` ms after the first unsaved edit. Saves never
 * overlap; changes made during a save trigger another one afterwards.
 */
export function createAutoSaver({ save, delay, maxWait, onError }: AutoSaverOptions): AutoSaver {
  let timer: ReturnType<typeof setTimeout> | undefined
  let firstPendingAt: number | null = null
  let inFlight: Promise<void> | null = null
  let dirtyDuringSave = false
  let disposed = false
  // Read through a function: TypeScript can't see these flags change across awaits.
  const isActive = () => !disposed
  const consumeDirty = () => {
    const dirty = dirtyDuringSave
    dirtyDuringSave = false
    return dirty
  }

  const clearTimer = () => {
    if (timer !== undefined) clearTimeout(timer)
    timer = undefined
  }

  const run = async (): Promise<void> => {
    clearTimer()
    if (firstPendingAt === null || disposed) return
    if (inFlight) {
      dirtyDuringSave = true
      await inFlight
      return
    }
    firstPendingAt = null
    inFlight = (async () => {
      try {
        await save()
      } catch (error) {
        onError?.(error)
      } finally {
        inFlight = null
      }
    })()
    await inFlight
    if (consumeDirty() && isActive()) {
      firstPendingAt ??= Date.now()
      await run()
    }
  }

  const schedule = () => {
    if (disposed) return
    if (inFlight) {
      dirtyDuringSave = true
      return
    }
    const now = Date.now()
    firstPendingAt ??= now
    const wait = Math.max(0, Math.min(delay, firstPendingAt + maxWait - now))
    clearTimer()
    timer = setTimeout(() => {
      void run()
    }, wait)
  }

  return {
    schedule,
    flush: async () => {
      if (inFlight) await inFlight
      await run()
    },
    dispose: () => {
      disposed = true
      clearTimer()
    },
  }
}
