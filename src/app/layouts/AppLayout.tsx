import { Link, NavLink, Outlet } from 'react-router'
import { paths } from '@/app/paths'
import { Logo } from '@/components/brand/Logo'
import { SkipLink } from '@/components/layout/SkipLink'
import { cn } from '@/lib/utils'

const APP_NAV = [
  { label: 'Projects', to: paths.dashboard },
  { label: 'Gallery', to: paths.gallery },
] as const

/**
 * Signed-in area (dashboard). Light theme.
 * Phase 1 adds the auth guard and the account menu on the right.
 */
export function AppLayout() {
  return (
    <div className="flex min-h-svh flex-col bg-muted/30">
      <SkipLink />
      <header className="sticky top-0 z-40 border-b bg-background">
        <div className="mx-auto flex h-14 max-w-6xl items-center gap-6 px-4 sm:px-6">
          <Link
            to={paths.dashboard}
            aria-label="SpacePlanner dashboard"
            className="rounded-md focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
          >
            <Logo />
          </Link>
          <nav aria-label="App" className="flex items-center gap-1">
            {APP_NAV.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                className={({ isActive }) =>
                  cn(
                    'rounded-md px-2.5 py-1.5 text-sm font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground',
                    isActive && 'bg-muted text-foreground',
                  )
                }
              >
                {item.label}
              </NavLink>
            ))}
          </nav>
        </div>
      </header>
      <main id="main" className="flex-1">
        <Outlet />
      </main>
    </div>
  )
}
