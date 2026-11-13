import { useNavigation } from 'react-router'

/** Thin indeterminate bar shown while a route (or its lazy chunk) is loading. */
export function NavigationProgress() {
  const navigation = useNavigation()
  if (navigation.state === 'idle') return null

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-x-0 top-0 z-100 h-0.5 overflow-hidden bg-primary/15"
    >
      <div className="h-full w-1/3 animate-progress bg-primary motion-reduce:w-full motion-reduce:animate-none" />
    </div>
  )
}
