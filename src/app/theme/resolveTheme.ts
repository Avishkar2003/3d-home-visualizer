export type AppTheme = 'light' | 'dark'

export const DEFAULT_THEME: AppTheme = 'light'

/** Shape of React Router `handle` objects used by this app. */
export interface RouteHandle {
  /** Theme for this route and its children (the deepest route that sets one wins). */
  theme?: AppTheme
}

function isAppTheme(value: unknown): value is AppTheme {
  return value === 'light' || value === 'dark'
}

/** Reads `handle.theme` from an untyped React Router handle. */
export function themeFromHandle(handle: unknown): AppTheme | undefined {
  if (typeof handle !== 'object' || handle === null || !('theme' in handle)) return undefined
  return isAppTheme(handle.theme) ? handle.theme : undefined
}

/**
 * Picks the theme of the deepest matched route that declares one.
 * `handles` is ordered root → leaf, as returned by `useMatches()`.
 */
export function resolveTheme(
  handles: readonly unknown[],
  fallback: AppTheme = DEFAULT_THEME,
): AppTheme {
  for (let i = handles.length - 1; i >= 0; i -= 1) {
    const theme = themeFromHandle(handles[i])
    if (theme) return theme
  }
  return fallback
}
