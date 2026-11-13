import 'fake-indexeddb/auto'
import { IDBFactory } from 'fake-indexeddb'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createEmptyProjectData, singleFloorData } from '@/lib/projects/factory'
import {
  createProject,
  deleteProject,
  duplicateProject,
  getProject,
  listProjects,
  renameProject,
  saveProjectData,
  subscribeToProjects,
} from '@/lib/projects/repository'
import { closeDb, getDb } from '@/lib/storage/db'
import { ProjectNotFoundError, StorageUnavailableError } from '@/lib/storage/errors'
import type { Project, ProjectData } from '@/types/project'

const T0 = new Date('2026-03-01T09:00:00Z')

const PLAN: ProjectData = singleFloorData({
  walls: [
    {
      id: 'w1',
      x1: 0,
      y1: 0,
      x2: 4,
      y2: 0,
      thickness: 0.15,
      height: 2.7,
      color: '#ffffff',
      texture: null,
    },
  ],
})

/** Advances the (fake) clock so consecutive writes get distinct timestamps. */
function tick(minutes = 1) {
  vi.setSystemTime(new Date(Date.now() + minutes * 60_000))
}

async function create(title: string, data: ProjectData = createEmptyProjectData()) {
  const id = await createProject({ title, data })
  tick()
  return id
}

beforeEach(async () => {
  await closeDb()
  vi.stubGlobal('indexedDB', new IDBFactory()) // fresh, empty database per test
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(T0)
})

afterEach(async () => {
  vi.useRealTimers()
  await closeDb()
})

describe('project repository', () => {
  it('starts empty', async () => {
    expect(await listProjects()).toEqual([])
  })

  it('creates a private project with server-free defaults', async () => {
    const id = await createProject({ title: 'Beach house', data: PLAN })

    expect(id).toMatch(/^[0-9a-f-]{36}$/)
    expect(await getProject(id)).toEqual({
      id,
      ownerId: expect.any(String) as string,
      title: 'Beach house',
      thumbnailUrl: null,
      isPublic: false,
      createdAt: T0,
      updatedAt: T0,
      data: PLAN,
    })
  })

  it('uses the same owner ID for every project in this browser', async () => {
    const first = await getProject(await create('A'))
    const second = await getProject(await create('B'))
    expect(first?.ownerId).toBe(second?.ownerId)
  })

  it('trims titles and rejects invalid input instead of storing it', async () => {
    const id = await createProject({ title: '  Loft  ', data: PLAN })
    expect((await getProject(id))?.title).toBe('Loft')

    await expect(createProject({ title: '   ', data: PLAN })).rejects.toThrow()
    await expect(
      createProject({ title: 'Bad', data: { ...PLAN, unit: 'cm' } as unknown as ProjectData }),
    ).rejects.toThrow()
    expect(await listProjects()).toHaveLength(1)
  })

  it('lists the most recently edited projects first', async () => {
    const first = await create('First')
    const second = await create('Second')
    const third = await create('Third')

    expect((await listProjects()).map((p) => p.id)).toEqual([third, second, first])
  })

  it('renames a project and moves it to the top', async () => {
    const first = await create('First')
    await create('Second')

    await renameProject(first, 'Renamed')

    const [top] = await listProjects()
    expect(top).toMatchObject({ id: first, title: 'Renamed' })
    expect(top?.updatedAt.getTime()).toBeGreaterThan(T0.getTime())
    expect(top?.createdAt).toEqual(T0)
  })

  it('refuses to rename a project that does not exist', async () => {
    await expect(renameProject('missing', 'X')).rejects.toBeInstanceOf(ProjectNotFoundError)
  })

  it('duplicates a project with a deep copy of its plan', async () => {
    const id = await create('Beach house', PLAN)
    const source = await getProject(id)
    if (!source) throw new Error('Expected the source project to exist')

    const copyId = await duplicateProject(source)
    const copy = await getProject(copyId)

    expect(copy).toMatchObject({ title: 'Copy of Beach house', data: PLAN })
    expect(copy?.id).not.toBe(id)
    expect(copy?.data).not.toBe(source.data)
  })

  it('saves a plan and bumps updatedAt', async () => {
    const id = await create('Plan')
    tick(5)

    await saveProjectData(id, PLAN)

    const saved = await getProject(id)
    expect(saved?.data).toEqual(PLAN)
    expect(saved?.updatedAt.getTime()).toBeGreaterThan(T0.getTime())
    expect(saved?.title).toBe('Plan')
  })

  it('stores, keeps and clears the thumbnail', async () => {
    const id = await create('Plan')
    const thumbnailUrl = 'data:image/webp;base64,UklGR'
    await saveProjectData(id, PLAN, { thumbnailUrl })
    expect((await getProject(id))?.thumbnailUrl).toBe(thumbnailUrl)
    await saveProjectData(id, PLAN)
    expect((await getProject(id))?.thumbnailUrl).toBe(thumbnailUrl)
    await saveProjectData(id, PLAN, { thumbnailUrl: null })
    expect((await getProject(id))?.thumbnailUrl).toBeNull()
    await expect(
      saveProjectData(id, PLAN, { thumbnailUrl: 'javascript:alert(1)' }),
    ).rejects.toThrow()
  })

  it('rejects invalid plans and missing projects when saving', async () => {
    const id = await create('Plan')
    await expect(
      saveProjectData(id, {
        ...PLAN,
        floors: [{ ...PLAN.floors[0], walls: [{ id: 'w' }] }],
      } as unknown as ProjectData),
    ).rejects.toThrow()
    await expect(saveProjectData('missing', PLAN)).rejects.toBeInstanceOf(ProjectNotFoundError)
    expect((await getProject(id))?.data).toEqual(createEmptyProjectData())
  })

  it('deletes a project', async () => {
    const keep = await create('Keep')
    const remove = await create('Remove')

    await deleteProject(remove)

    expect(await getProject(remove)).toBeNull()
    expect((await listProjects()).map((p) => p.id)).toEqual([keep])
  })

  it('skips malformed records rather than crashing', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined)
    const good = await create('Good')
    const db = await getDb()
    await db.put('projects', { id: 'bad', title: 42, updatedAt: T0 } as unknown as Project)

    expect((await listProjects()).map((p) => p.id)).toEqual([good])
    expect(await getProject('bad')).toBeNull()
    expect(warn).toHaveBeenCalled()
  })

  describe('subscribeToProjects', () => {
    it('emits the current list and again after every change', async () => {
      const onNext = vi.fn<(projects: Project[]) => void>()
      const unsubscribe = subscribeToProjects(onNext, vi.fn())

      await vi.waitFor(() => {
        expect(onNext).toHaveBeenLastCalledWith([])
      })

      const id = await create('Live')
      await vi.waitFor(() => {
        expect(onNext.mock.lastCall?.[0].map((p) => p.id)).toEqual([id])
      })

      unsubscribe()
      const callsAfterUnsubscribe = onNext.mock.calls.length
      await create('Unseen')
      await new Promise((resolve) => setTimeout(resolve, 20))
      expect(onNext).toHaveBeenCalledTimes(callsAfterUnsubscribe)
    })

    it('picks up changes announced by other tabs', async () => {
      const onNext = vi.fn<(projects: Project[]) => void>()
      const unsubscribe = subscribeToProjects(onNext, vi.fn())
      await vi.waitFor(() => {
        expect(onNext).toHaveBeenCalledTimes(1)
      })

      // Simulate another tab: write directly, then broadcast.
      const db = await getDb()
      await db.put('projects', {
        id: 'from-other-tab',
        ownerId: 'owner',
        title: 'Other tab',
        thumbnailUrl: null,
        isPublic: false,
        createdAt: T0,
        updatedAt: T0,
        data: createEmptyProjectData(),
      })
      const otherTab = new BroadcastChannel('spaceplanner:projects')
      otherTab.postMessage('changed')
      otherTab.close()

      await vi.waitFor(() => {
        expect(onNext.mock.lastCall?.[0].map((p) => p.id)).toEqual(['from-other-tab'])
      })
      unsubscribe()
    })

    it('reports storage failures through onError', async () => {
      await closeDb()
      vi.stubGlobal('indexedDB', undefined)
      const onError = vi.fn()

      const unsubscribe = subscribeToProjects(vi.fn(), onError)

      await vi.waitFor(() => {
        expect(onError).toHaveBeenCalledWith(expect.any(StorageUnavailableError))
      })
      unsubscribe()
    })
  })
})
