import type { ComponentType } from 'react'
import { createBrowserRouter, type RouteObject } from 'react-router'
import { MarketingLayout } from '@/app/layouts/MarketingLayout'
import { RootLayout } from '@/app/layouts/RootLayout'
import { NotFoundPage } from '@/app/pages/NotFoundPage'
import { RouteErrorPage } from '@/app/pages/RouteErrorPage'
import type { RouteHandle } from '@/app/theme/resolveTheme'
import { FullPageLoader } from '@/components/feedback/FullPageLoader'

/**
 * Lazy-loads a named component export so each route ships in its own chunk.
 * (`NoInfer` keeps `K` inferred from `name` only, so modules may export extras.)
 */
function lazyComponent<K extends string>(
  load: () => Promise<Record<NoInfer<K>, ComponentType>>,
  name: K,
) {
  return async () => {
    const module = await load()
    return { Component: module[name] }
  }
}

const light: RouteHandle = { theme: 'light' }
// Keep in sync with the pre-paint script in index.html.
const dark: RouteHandle = { theme: 'dark' }

export const routes: RouteObject[] = [
  {
    id: 'root',
    Component: RootLayout,
    HydrateFallback: FullPageLoader,
    ErrorBoundary: RouteErrorPage,
    children: [
      {
        // Catches page errors while keeping RootLayout (theme, toasts) mounted.
        ErrorBoundary: RouteErrorPage,
        children: [
          {
            Component: MarketingLayout,
            handle: light,
            children: [
              {
                index: true,
                lazy: lazyComponent(() => import('@/features/landing/LandingPage'), 'LandingPage'),
              },
              {
                path: 'gallery',
                lazy: lazyComponent(
                  () => import('@/features/gallery/pages/GalleryPage'),
                  'GalleryPage',
                ),
              },
              { path: '*', Component: NotFoundPage },
            ],
          },
          // No login: projects are stored in this browser (see lib/storage).
          {
            handle: light,
            lazy: lazyComponent(() => import('@/app/layouts/AppLayout'), 'AppLayout'),
            children: [
              {
                path: 'dashboard',
                lazy: lazyComponent(
                  () => import('@/features/dashboard/pages/DashboardPage'),
                  'DashboardPage',
                ),
              },
            ],
          },
          {
            path: 'editor/:projectId',
            handle: dark,
            lazy: lazyComponent(() => import('@/features/editor/EditorPage'), 'EditorPage'),
          },
          {
            path: 'view/:projectId',
            handle: dark,
            lazy: lazyComponent(
              () => import('@/features/sharing/pages/SharedViewPage'),
              'SharedViewPage',
            ),
          },
        ],
      },
    ],
  },
]

export function createAppRouter() {
  return createBrowserRouter(routes)
}
