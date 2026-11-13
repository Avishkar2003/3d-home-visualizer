import { duplicateTitle } from '@/lib/projects/factory'
import {
  parseProject,
  projectDataSchema,
  projectTitleSchema,
  thumbnailSchema,
} from '@/lib/projects/schema'
import { notifyProjectsChanged, onProjectsChanged } from '@/lib/storage/changes'
import { getDb } from '@/lib/storage/db'
import { ProjectNotFoundError } from '@/lib/storage/errors'
import { getLocalOwnerId } from '@/lib/storage/localOwner'
import type { Project, ProjectData } from '@/types/project'

/**
 * All project persistence goes through this module. Projects live in the
 * browser's IndexedDB; there is no server, so this is also where writes are
 * validated (the role security rules would play with a backend).
 */

/** All stored projects, most recently edited first. Malformed records are skipped. */
export async function listProjects(): Promise<Project[]> {
  const db = await getDb()
  const records = await db.getAllFromIndex('projects', 'by-updatedAt')
  const projects: Project[] = []
  for (const record of records.reverse()) {
    const project = parseProject(record)
    if (project) projects.push(project)
    else console.warn('[projects] Ignoring malformed project record', record)
  }
  return projects
}

/** A single project, or `null` if it doesn't exist (or is malformed). */
export async function getProject(projectId: string): Promise<Project | null> {
  const db = await getDb()
  const record = await db.get('projects', projectId)
  return record ? parseProject(record) : null
}

/**
 * Live list of projects: emits now and after every change in this or any other
 * tab. Errors are delivered through `onError`, never thrown. Returns an
 * unsubscribe function.
 */
export function subscribeToProjects(
  onNext: (projects: Project[]) => void,
  onError: (error: unknown) => void,
): () => void {
  let active = true
  let latestRequest = 0

  const load = () => {
    const request = ++latestRequest
    listProjects().then(
      (projects) => {
        if (active && request === latestRequest) onNext(projects)
      },
      (error: unknown) => {
        if (active && request === latestRequest) onError(error)
      },
    )
  }

  const unsubscribe = onProjectsChanged(load)
  load()

  return () => {
    active = false
    unsubscribe()
  }
}

export interface CreateProjectInput {
  title: string
  data: ProjectData
}

/** Creates a project and resolves with its new ID. */
export async function createProject({ title, data }: CreateProjectInput): Promise<string> {
  const now = new Date()
  const project: Project = {
    id: crypto.randomUUID(),
    ownerId: getLocalOwnerId(),
    title: projectTitleSchema.parse(title),
    thumbnailUrl: null,
    isPublic: false,
    createdAt: now,
    updatedAt: now,
    data: projectDataSchema.parse(data),
  }

  const db = await getDb()
  await db.add('projects', project)
  notifyProjectsChanged()
  void requestPersistentStorage()
  return project.id
}

export async function renameProject(projectId: string, title: string): Promise<void> {
  const validTitle = projectTitleSchema.parse(title)
  const db = await getDb()
  const transaction = db.transaction('projects', 'readwrite')
  const existing = await transaction.store.get(projectId)
  // Nothing was written, so the transaction simply completes.
  if (!existing) throw new ProjectNotFoundError(projectId)
  await transaction.store.put({ ...existing, title: validTitle, updatedAt: new Date() })
  await transaction.done
  notifyProjectsChanged()
}

/** Saves a project's plan (walls, rooms, openings, furniture, unit) and bumps `updatedAt`. */
export interface SaveOptions {
  /** New thumbnail (data URL), null to remove it; leave out to keep the current one. */
  thumbnailUrl?: string | null
}

export async function saveProjectData(
  projectId: string,
  data: ProjectData,
  { thumbnailUrl }: SaveOptions = {},
): Promise<void> {
  const validData = projectDataSchema.parse(data)
  const validThumbnail =
    thumbnailUrl === undefined || thumbnailUrl === null
      ? thumbnailUrl
      : thumbnailSchema.parse(thumbnailUrl)
  const db = await getDb()
  const transaction = db.transaction('projects', 'readwrite')
  const existing = await transaction.store.get(projectId)
  // Nothing was written, so the transaction simply completes.
  if (!existing) throw new ProjectNotFoundError(projectId)
  await transaction.store.put({
    ...existing,
    data: validData,
    ...(validThumbnail === undefined ? {} : { thumbnailUrl: validThumbnail }),
    updatedAt: new Date(),
  })
  await transaction.done
  notifyProjectsChanged()
}

/** Copies a project's plan into a new project. The thumbnail is regenerated on first save. */
export async function duplicateProject(source: Project): Promise<string> {
  return createProject({ title: duplicateTitle(source.title), data: structuredClone(source.data) })
}

export async function deleteProject(projectId: string): Promise<void> {
  const db = await getDb()
  await db.delete('projects', projectId)
  notifyProjectsChanged()
}

let persistenceRequested = false

/**
 * Asks the browser not to evict our data under storage pressure. Chrome decides
 * silently; Firefox may ask the user once. Failure is harmless.
 */
async function requestPersistentStorage(): Promise<void> {
  if (persistenceRequested) return
  persistenceRequested = true
  try {
    if (typeof navigator !== 'undefined' && 'storage' in navigator) {
      if (!(await navigator.storage.persisted())) await navigator.storage.persist()
    }
  } catch {
    // Not supported or denied: data is still stored, just "best effort".
  }
}
