import { useCallback, useEffect, useState } from 'react'
import { getProject } from '@/lib/projects/repository'
import type { Project } from '@/types/project'

export type ProjectState =
  | { status: 'loading' }
  | { status: 'ready'; project: Project }
  | { status: 'not-found' }
  | { status: 'error'; error: unknown }

interface KeyedState {
  key: string
  value: ProjectState
}

/** Loads one project for the editor. Keyed by (id, attempt) so retries show loading at once. */
export function useProject(projectId: string): ProjectState & { retry: () => void } {
  const [attempt, setAttempt] = useState(0)
  const [state, setState] = useState<KeyedState | null>(null)
  const key = `${projectId}:${attempt}`

  useEffect(() => {
    let active = true
    getProject(projectId).then(
      (project) => {
        if (active) {
          setState({ key, value: project ? { status: 'ready', project } : { status: 'not-found' } })
        }
      },
      (error: unknown) => {
        if (active) setState({ key, value: { status: 'error', error } })
      },
    )
    return () => {
      active = false
    }
  }, [projectId, key])

  const retry = useCallback(() => {
    setAttempt((value) => value + 1)
  }, [])

  const value: ProjectState = state?.key === key ? state.value : { status: 'loading' }
  return { ...value, retry }
}
