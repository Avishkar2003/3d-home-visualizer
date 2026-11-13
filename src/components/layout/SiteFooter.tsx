import { Link, type To } from 'react-router'
import { paths } from '@/app/paths'
import { Logo } from '@/components/brand/Logo'
import { APP_NAME } from '@/lib/constants'

interface FooterLink {
  label: string
  to: To
}

const FOOTER_COLUMNS: readonly { title: string; links: readonly FooterLink[] }[] = [
  {
    title: 'Product',
    links: [
      { label: 'Features', to: { pathname: paths.home, hash: '#features' } },
      { label: 'Gallery', to: paths.gallery },
    ],
  },
  {
    title: 'Design',
    links: [
      { label: 'Start designing', to: paths.dashboard },
      { label: 'My projects', to: paths.dashboard },
    ],
  },
]

export function SiteFooter() {
  const year = new Date().getFullYear()

  return (
    <footer className="border-t bg-muted/30">
      <div className="mx-auto grid max-w-6xl gap-10 px-4 py-12 sm:grid-cols-[2fr_1fr_1fr] sm:px-6">
        <div className="space-y-3">
          <Logo />
          <p className="max-w-xs text-sm text-muted-foreground">
            Plan, furnish and walk through your space in your browser. Free for everyone.
          </p>
        </div>

        {FOOTER_COLUMNS.map((column) => (
          <nav key={column.title} aria-label={column.title} className="space-y-3">
            <h2 className="text-sm font-medium">{column.title}</h2>
            <ul className="space-y-2 text-sm text-muted-foreground">
              {column.links.map((link) => (
                <li key={link.label}>
                  <Link to={link.to} className="transition-colors hover:text-foreground">
                    {link.label}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
        ))}
      </div>
      <div className="border-t">
        <p className="mx-auto max-w-6xl px-4 py-6 text-xs text-muted-foreground sm:px-6">
          © {year} {APP_NAME}. No subscriptions, no watermarks, no export limits.
        </p>
      </div>
    </footer>
  )
}
