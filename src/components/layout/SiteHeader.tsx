import { Link } from 'react-router'
import { paths } from '@/app/paths'
import { Logo } from '@/components/brand/Logo'
import { Button } from '@/components/ui/button'

const NAV_LINKS = [
  { label: 'Features', to: { pathname: paths.home, hash: '#features' } },
  { label: 'Gallery', to: { pathname: paths.gallery } },
] as const

export function SiteHeader() {
  return (
    <header className="sticky top-0 z-40 border-b bg-background/80 backdrop-blur supports-backdrop-filter:bg-background/60">
      <div className="mx-auto flex h-14 max-w-6xl items-center gap-6 px-4 sm:px-6">
        <Link
          to={paths.home}
          aria-label="SpacePlanner home"
          className="rounded-md focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
        >
          <Logo />
        </Link>

        <nav aria-label="Main" className="hidden items-center gap-1 sm:flex">
          {NAV_LINKS.map((link) => (
            <Button key={link.label} variant="ghost" size="sm" asChild>
              <Link to={link.to}>{link.label}</Link>
            </Button>
          ))}
        </nav>

        <div className="ml-auto flex items-center gap-2">
          <Button variant="ghost" size="sm" className="hidden sm:inline-flex" asChild>
            <Link to={paths.dashboard}>My projects</Link>
          </Button>
          <Button size="sm" asChild>
            <Link to={paths.dashboard}>Start designing free</Link>
          </Button>
        </div>
      </div>
    </header>
  )
}
