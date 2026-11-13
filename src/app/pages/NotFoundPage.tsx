import { Link } from 'react-router'
import { paths } from '@/app/paths'
import { Button } from '@/components/ui/button'
import { useDocumentTitle } from '@/hooks/useDocumentTitle'

export function NotFoundPage() {
  useDocumentTitle('Page not found')

  return (
    <section className="mx-auto flex max-w-md flex-col items-center px-4 py-24 text-center">
      <p className="font-mono text-sm font-medium text-primary">404</p>
      <h1 className="mt-2 font-heading text-3xl font-semibold tracking-tight">Page not found</h1>
      <p className="mt-3 text-pretty text-muted-foreground">
        The page you&apos;re looking for doesn&apos;t exist or has moved.
      </p>
      <div className="mt-8 flex flex-wrap justify-center gap-2">
        <Button asChild>
          <Link to={paths.home}>Go to home page</Link>
        </Button>
        <Button variant="outline" asChild>
          <Link to={paths.dashboard}>Open dashboard</Link>
        </Button>
      </div>
    </section>
  )
}
