/**
 * Single source of truth for URLs. Use these instead of string literals so a
 * route rename is a one-line change.
 */
export const paths = {
  home: '/',
  dashboard: '/dashboard',
  gallery: '/gallery',
  editor: (projectId: string) => `/editor/${encodeURIComponent(projectId)}`,
  view: (projectId: string) => `/view/${encodeURIComponent(projectId)}`,
} as const
