import { useMatches } from 'react-router'
import { resolveTheme, type AppTheme } from '@/app/theme/resolveTheme'

/** Theme declared by the current route hierarchy via `handle: { theme }`. */
export function useRouteTheme(): AppTheme {
  const matches = useMatches()
  return resolveTheme(matches.map((match) => match.handle))
}
