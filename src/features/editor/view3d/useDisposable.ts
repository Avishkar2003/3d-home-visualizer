import { useEffect } from 'react'

/** Disposes GPU resources created in a useMemo when they're replaced or unmounted. */
export function useDisposable(resources: readonly { dispose: () => void }[]): void {
  useEffect(
    () => () => {
      for (const resource of resources) resource.dispose()
    },
    [resources],
  )
}
