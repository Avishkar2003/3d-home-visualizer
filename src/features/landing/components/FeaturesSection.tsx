import {
  Cuboid,
  Download,
  Footprints,
  PencilRuler,
  Sofa,
  SquareDashed,
  type LucideIcon,
} from 'lucide-react'

interface Feature {
  icon: LucideIcon
  title: string
  description: string
}

const FEATURES: readonly Feature[] = [
  {
    icon: PencilRuler,
    title: 'Draw walls precisely',
    description:
      'Click to place walls with grid snapping and live length labels. Switch between meters and feet at any time.',
  },
  {
    icon: SquareDashed,
    title: 'Rooms detected for you',
    description:
      'Close a shape and SpacePlanner finds the room and calculates its floor area automatically.',
  },
  {
    icon: Sofa,
    title: 'Furnish with drag and drop',
    description:
      'Browse furniture by category, drop it onto your plan, then move, rotate and recolor every piece.',
  },
  {
    icon: Cuboid,
    title: 'Instant 3D',
    description:
      'Every change appears in 3D straight away. Orbit around the model and switch between day and night lighting.',
  },
  {
    icon: Footprints,
    title: 'Walk through it',
    description:
      'Step inside with first-person controls (WASD and mouse) to get a real feel for the space.',
  },
  {
    icon: Download,
    title: 'Export in high quality',
    description:
      'Download PNG and PDF plans and render 3D snapshots up to 4K. No watermarks, no limits.',
  },
]

export function FeaturesSection() {
  return (
    <section id="features" className="scroll-mt-16 border-t bg-muted/30">
      <div className="mx-auto max-w-6xl px-4 py-20 sm:px-6">
        <div className="mx-auto max-w-2xl text-center">
          <h2 className="font-heading text-3xl font-semibold tracking-tight text-balance">
            Everything you need to plan a room
          </h2>
          <p className="mt-3 text-pretty text-muted-foreground">
            From the first wall to a furnished 3D walkthrough, all in one place.
          </p>
        </div>

        <ul className="mt-12 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {FEATURES.map(({ icon: Icon, title, description }) => (
            <li key={title} className="rounded-xl border bg-card p-6">
              <div className="mb-4 flex size-10 items-center justify-center rounded-lg bg-accent text-accent-foreground">
                <Icon className="size-5" aria-hidden="true" />
              </div>
              <h3 className="font-medium">{title}</h3>
              <p className="mt-1.5 text-sm text-muted-foreground">{description}</p>
            </li>
          ))}
        </ul>
      </div>
    </section>
  )
}
