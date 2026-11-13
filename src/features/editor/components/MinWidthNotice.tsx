import { MonitorSmartphone } from 'lucide-react'
import { Link } from 'react-router'
import { paths } from '@/app/paths'
import { Button } from '@/components/ui/button'
import { EDITOR_MIN_WIDTH_PX } from '@/features/editor/constants'

/** Shown instead of the editor on screens narrower than the supported minimum. */
export function MinWidthNotice() {
  return (
    <main className="flex min-h-svh items-center justify-center bg-background px-6 text-center">
      <div className="max-w-sm">
        <MonitorSmartphone
          className="mx-auto mb-4 size-10 text-muted-foreground"
          aria-hidden="true"
        />
        <h1 className="font-heading text-xl font-semibold tracking-tight">
          The editor needs a bigger screen
        </h1>
        <p className="mt-2 text-sm text-pretty text-muted-foreground">
          SpacePlanner&apos;s editor is designed for screens at least {EDITOR_MIN_WIDTH_PX}px wide.
          Widen your browser window or switch to a laptop or desktop.
        </p>
        <Button variant="outline" className="mt-6" asChild>
          <Link to={paths.dashboard}>Back to projects</Link>
        </Button>
      </div>
    </main>
  )
}
