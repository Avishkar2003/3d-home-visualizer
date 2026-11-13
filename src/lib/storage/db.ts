import { openDB, type DBSchema, type IDBPDatabase } from 'idb'
import { StorageUnavailableError } from '@/lib/storage/errors'
import type { Project } from '@/types/project'

/**
 * SpacePlanner stores everything in the browser's IndexedDB. There is no
 * server: data lives in this browser profile only.
 *
 * Schema changes: bump DB_VERSION and add a migration step in `upgrade`
 * (switch on `oldVersion`, falling through each version in order).
 */

export const DB_NAME = 'spaceplanner'
export const DB_VERSION = 1

export interface SpacePlannerDB extends DBSchema {
  projects: {
    key: string
    value: Project
    indexes: { 'by-updatedAt': Date }
  }
}

export type SpacePlannerDatabase = IDBPDatabase<SpacePlannerDB>

let dbPromise: Promise<SpacePlannerDatabase> | undefined

/** Opens (and creates or migrates) the database once per page; later calls reuse it. */
export function getDb(): Promise<SpacePlannerDatabase> {
  dbPromise ??= openDatabase().catch((error: unknown) => {
    // Don't cache failures: a later call (e.g. "Try again") should retry the open.
    dbPromise = undefined
    throw error
  })
  return dbPromise
}

async function openDatabase(): Promise<SpacePlannerDatabase> {
  if (typeof indexedDB === 'undefined') throw new StorageUnavailableError()

  try {
    const db = await openDB<SpacePlannerDB>(DB_NAME, DB_VERSION, {
      upgrade(database, oldVersion) {
        if (oldVersion < 1) {
          const projects = database.createObjectStore('projects', { keyPath: 'id' })
          projects.createIndex('by-updatedAt', 'updatedAt')
        }
      },
      blocking() {
        // A newer version of the app opened in another tab and needs to upgrade:
        // step aside so it isn't blocked. This tab reopens on its next access.
        void dbPromise?.then((database) => {
          database.close()
        })
        dbPromise = undefined
      },
      terminated() {
        dbPromise = undefined
      },
    })
    return db
  } catch (error) {
    // Some browsers throw on open when storage is disabled (e.g. old private modes).
    if (error instanceof DOMException && error.name === 'InvalidStateError') {
      throw new StorageUnavailableError(error)
    }
    throw error
  }
}

/** Test helper: closes the connection so the next `getDb()` starts fresh. */
export async function closeDb(): Promise<void> {
  const pending = dbPromise
  dbPromise = undefined
  if (!pending) return
  try {
    ;(await pending).close()
  } catch {
    // The open had failed; there is nothing to close.
  }
}
