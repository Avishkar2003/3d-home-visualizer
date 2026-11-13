const OWNER_KEY = 'spaceplanner:owner-id'

let cachedOwnerId: string | undefined

/**
 * Stable random ID for this browser, stored as each project's `ownerId`.
 * Keeps the data model ready for accounts or a backend later; nothing
 * depends on it today. Falls back to a per-session ID if localStorage is blocked.
 */
export function getLocalOwnerId(): string {
  if (cachedOwnerId) return cachedOwnerId
  try {
    const existing = localStorage.getItem(OWNER_KEY)
    if (existing) {
      cachedOwnerId = existing
    } else {
      cachedOwnerId = crypto.randomUUID()
      localStorage.setItem(OWNER_KEY, cachedOwnerId)
    }
  } catch {
    cachedOwnerId = crypto.randomUUID()
  }
  return cachedOwnerId
}
