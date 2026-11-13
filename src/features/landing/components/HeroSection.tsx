import { ArrowRight, Sparkles } from 'lucide-react'
import { Link } from 'react-router'
import { paths } from '@/app/paths'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { HeroPlanIllustration } from '@/features/landing/components/HeroPlanIllustration'

export function HeroSection() {
  return (
    <section className="relative isolate overflow-hidden">
      <div
        aria-hidden="true"
        className="absolute inset-0 -z-10 bg-grid mask-[radial-gradient(ellipse_at_top,black,transparent_70%)] opacity-70"
      />
      <div className="mx-auto grid max-w-6xl items-center gap-12 px-4 py-16 sm:px-6 md:py-24 lg:grid-cols-2">
        <div>
          <Badge variant="secondary" className="mb-5">
            <Sparkles data-icon="inline-start" />
            100% free · no watermarks
          </Badge>
          <h1 className="font-heading text-4xl font-semibold tracking-tight text-balance sm:text-5xl">
            Design your space in 2D. Walk through it in 3D.
          </h1>
          <p className="mt-5 max-w-xl text-lg text-pretty text-muted-foreground">
            Draw walls, drop in doors, windows and furniture, and see your home come to life right
            in your browser. No downloads, no subscriptions.
          </p>
          <div className="mt-8 flex flex-wrap gap-3">
            <Button size="lg" className="h-11 px-5 text-base" asChild>
              <Link to={paths.dashboard}>
                Start designing free
                <ArrowRight data-icon="inline-end" />
              </Link>
            </Button>
            <Button size="lg" variant="outline" className="h-11 px-5 text-base" asChild>
              <a href="#features">See features</a>
            </Button>
          </div>
          <p className="mt-4 text-sm text-muted-foreground">
            No sign-up, no credit card, no plan tiers.
          </p>
        </div>
        <HeroPlanIllustration />
      </div>
    </section>
  )
}
