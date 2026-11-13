import { useCallback, useEffect, useState } from 'react'
import { subscribeToProjects } from '@/lib/projects/repository'
import type { Project } from '@/types/project'

export type ProjectsState =
  | { status: 'loading' }
  | { status: 'ready'; projects: Project[] }
  | { status: 'error'; error: unknown }

interface AttemptState {
  attempt: number
  value: ProjectsState
}

/**
 * Live list of stored projects (updates after changes in any tab).
 * State is tagged with the attempt that produced it, so "Try again" shows
 * loading immediately without resetting state inside the effect.
 */
export function useProjects(): ProjectsState & { retry: () => void } {
  const [attempt, setAttempt] = useState(0)
  const [state, setState] = useState<AttemptState | null>(null)

  useEffect(
    () =>
      subscribeToProjects(
        (projects) => {
          setState({ attempt, value: { status: 'ready', projects } })
        },
        (error) => {
          setState({ attempt, value: { status: 'error', error } })
        },
      ),
    [attempt],
  )

  const retry = useCallback(() => {
    setAttempt((value) => value + 1)
  }, [])

  const value: ProjectsState = state?.attempt === attempt ? state.value : { status: 'loading' }
  return { ...value, retry }
}
