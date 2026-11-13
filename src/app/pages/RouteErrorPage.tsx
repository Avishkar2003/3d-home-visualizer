import { CircleAlert, RefreshCw } from 'lucide-react'
import { Link, useRouteError } from 'react-router'
import { describeError } from '@/app/pages/describeError'
import { paths } from '@/app/paths'
import { Button } from '@/components/ui/button'
import { useDocumentTitle } from '@/hooks/useDocumentTitle'

/** Route-level error boundary (render errors, failed lazy imports, thrown responses). */
export function RouteErrorPage() {
  const error = useRouteError()
  const { title, message, status, details } = describeError(error)
  const showDetails = import.meta.env.DEV && Boolean(details)
  useDocumentTitle(title)

  return (
    <main className="flex min-h-svh items-center justify-center bg-background px-6 py-16">
      <div className="w-full max-w-lg text-center">
        <div className="mx-auto mb-4 flex size-12 items-center justify-center rounded-xl bg-destructive/10 text-destructive">
          <CircleAlert className="size-6" aria-hidden="true" />
        </div>
        {status ? (
          <p className="font-mono text-sm font-medium text-muted-foreground">Error {status}</p>
        ) : null}
        <h1 className="mt-1 font-heading text-2xl font-semibold tracking-tight">{title}</h1>
        <p className="mt-2 text-sm text-pretty text-muted-foreground">{message}</p>
        <div className="mt-6 flex flex-wrap justify-center gap-2">
          <Button
            onClick={() => {
              window.location.reload()
            }}
          >
            <RefreshCw data-icon="inline-start" />
            Reload page
          </Button>
          <Button variant="outline" asChild>
            <Link to={paths.home} reloadDocument>
              Go to home page
            </Link>
          </Button>
        </div>
        {showDetails ? (
          <pre className="mt-8 max-h-64 overflow-auto rounded-lg bg-muted p-4 text-left font-mono text-xs whitespace-pre-wrap">
            {details}
          </pre>
        ) : null}
      </div>
    </main>
  )
}
