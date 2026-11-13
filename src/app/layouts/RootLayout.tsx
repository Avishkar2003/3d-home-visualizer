import { Outlet, ScrollRestoration } from 'react-router'
import { useDocumentTheme } from '@/app/theme/useDocumentTheme'
import { useRouteTheme } from '@/app/theme/useRouteTheme'
import { NavigationProgress } from '@/components/feedback/NavigationProgress'
import { Toaster } from '@/components/ui/sonner'
import { TooltipProvider } from '@/components/ui/tooltip'

/**
 * Top of the route tree: global providers that need router context.
 * The active theme comes from the deepest matched route's `handle.theme`.
 */
export function RootLayout() {
  const theme = useRouteTheme()
  useDocumentTheme(theme)

  return (
    <TooltipProvider delayDuration={300}>
      <NavigationProgress />
      <Outlet />
      <Toaster theme={theme} position="bottom-right" closeButton />
      <ScrollRestoration />
    </TooltipProvider>
  )
}
