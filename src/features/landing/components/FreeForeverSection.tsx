import { ArrowRight, Check } from 'lucide-react'
import { Link } from 'react-router'
import { paths } from '@/app/paths'
import { Button } from '@/components/ui/button'

const PROMISES = [
  'No subscriptions or plan tiers',
  'No watermarks on exports',
  'No export or project limits',
] as const

export function FreeForeverSection() {
  return (
    <section className="border-t">
      <div className="mx-auto max-w-6xl px-4 py-20 sm:px-6">
        <div className="rounded-2xl bg-primary px-6 py-12 text-primary-foreground sm:px-12">
          <div className="grid items-center gap-8 lg:grid-cols-[1fr_auto]">
            <div>
              <h2 className="font-heading text-3xl font-semibold tracking-tight text-balance">
                Free. Actually free.
              </h2>
              <ul className="mt-5 grid gap-2 sm:grid-cols-3">
                {PROMISES.map((promise) => (
                  <li key={promise} className="flex items-center gap-2 text-sm">
                    <Check className="size-4 shrink-0" aria-hidden="true" />
                    {promise}
                  </li>
                ))}
              </ul>
            </div>
            <Button
              size="lg"
              variant="secondary"
              className="h-11 justify-self-start px-5 text-base lg:justify-self-end"
              asChild
            >
              <Link to={paths.dashboard}>
                Start designing free
                <ArrowRight data-icon="inline-end" />
              </Link>
            </Button>
          </div>
        </div>
      </div>
    </section>
  )
}
