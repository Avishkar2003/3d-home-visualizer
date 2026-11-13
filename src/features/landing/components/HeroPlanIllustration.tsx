import { useId } from 'react'

/** Interior wall segments, door gaps are simply left out. Coordinates in a 480×380 viewBox. */
const INTERIOR_WALLS = [
  'M300 20V120',
  'M300 170V210',
  'M20 210H200',
  'M250 210H330',
  'M380 210H460',
  'M260 210V340',
] as const

/** Door leaf + swing arc, hinged at the end of each gap. */
const DOORS = [
  'M250 210L250 260A50 50 0 0 1 200 210',
  'M380 210L380 260A50 50 0 0 1 330 210',
  'M300 170L250 170A50 50 0 0 1 300 120',
] as const

const WINDOWS = [
  { x: 80, y: 16, width: 120, height: 8 },
  { x: 340, y: 16, width: 80, height: 8 },
  { x: 16, y: 250, width: 8, height: 60 },
  { x: 456, y: 60, width: 8, height: 80 },
] as const

const ROOM_LABELS = [
  { x: 160, y: 72, name: 'Living', area: '21.3 m²' },
  { x: 380, y: 98, name: 'Kitchen', area: '12.2 m²' },
  { x: 214, y: 312, name: 'Bedroom', area: '12.5 m²' },
  { x: 298, y: 248, name: 'Bath', area: '10.4 m²' },
] as const

/**
 * Static hero visual: a small furnished 2D plan framed like the editor.
 * (The animated 2D → 3D transition is part of the Phase 5 polish.)
 */
export function HeroPlanIllustration() {
  const titleId = useId()

  return (
    <figure className="relative mx-auto w-full max-w-xl">
      <div
        aria-hidden="true"
        className="absolute -inset-6 -z-10 rounded-[2rem] bg-primary/10 blur-3xl"
      />
      <div className="rounded-2xl border bg-card p-3 shadow-xl shadow-primary/5">
        <div className="mb-3 flex items-center justify-between px-1" aria-hidden="true">
          <div className="flex gap-1.5">
            <span className="size-2.5 rounded-full bg-muted-foreground/25" />
            <span className="size-2.5 rounded-full bg-muted-foreground/25" />
            <span className="size-2.5 rounded-full bg-muted-foreground/25" />
          </div>
          <div className="flex rounded-md bg-muted p-0.5 text-xs font-medium">
            <span className="rounded bg-background px-2 py-0.5 shadow-sm">2D</span>
            <span className="px-2 py-0.5 text-muted-foreground">3D</span>
          </div>
        </div>

        <svg
          viewBox="0 0 480 380"
          role="img"
          aria-labelledby={titleId}
          className="h-auto w-full rounded-lg bg-grid"
        >
          <title id={titleId}>
            Example floor plan with a living room, kitchen, bedroom and bathroom
          </title>

          {/* Room floors */}
          <g className="fill-primary/6">
            <rect x="20" y="20" width="280" height="190" />
            <rect x="300" y="20" width="160" height="190" className="fill-amber-500/8" />
            <rect x="20" y="210" width="240" height="130" className="fill-emerald-500/8" />
            <rect x="260" y="210" width="200" height="130" className="fill-sky-500/10" />
          </g>

          {/* Furniture */}
          <g className="fill-card stroke-muted-foreground/50" strokeWidth="1.5">
            {/* Living: sofa, coffee table, armchair */}
            <rect x="50" y="140" width="140" height="44" rx="6" />
            <rect x="50" y="140" width="140" height="12" rx="4" />
            <rect x="90" y="95" width="60" height="30" rx="4" />
            <rect x="222" y="92" width="44" height="44" rx="8" />
            {/* Kitchen: counters and round table */}
            <rect x="310" y="30" width="140" height="24" rx="2" />
            <rect x="426" y="54" width="24" height="100" rx="2" />
            <circle cx="356" cy="150" r="26" />
            {/* Bedroom: bed with pillows, nightstand */}
            <rect x="60" y="232" width="110" height="96" rx="6" />
            <rect x="70" y="240" width="40" height="18" rx="4" />
            <rect x="120" y="240" width="40" height="18" rx="4" />
            <rect x="28" y="236" width="26" height="26" rx="3" />
            {/* Bath: tub, sink, toilet */}
            <rect x="388" y="278" width="62" height="52" rx="12" />
            <rect x="276" y="296" width="40" height="32" rx="8" />
            <ellipse cx="350" cy="314" rx="14" ry="17" />
          </g>

          {/* Walls */}
          <g className="stroke-foreground" fill="none" strokeLinecap="square">
            <rect x="20" y="20" width="440" height="320" strokeWidth="8" />
            {INTERIOR_WALLS.map((d) => (
              <path key={d} d={d} strokeWidth="5" />
            ))}
          </g>

          {/* Windows: a break in the wall with a thin double line */}
          <g className="fill-background stroke-foreground" strokeWidth="1.5">
            {WINDOWS.map((w) => (
              <rect key={`${w.x}-${w.y}`} {...w} />
            ))}
          </g>

          {/* Doors */}
          <g className="stroke-primary" fill="none" strokeWidth="1.5">
            {DOORS.map((d) => (
              <path key={d} d={d} />
            ))}
          </g>

          {/* Room labels with auto-calculated areas */}
          <g textAnchor="middle" className="font-sans">
            {ROOM_LABELS.map((label) => (
              <text key={label.name} x={label.x} y={label.y}>
                <tspan className="fill-foreground text-[13px] font-medium">{label.name}</tspan>
                <tspan x={label.x} dy="15" className="fill-muted-foreground text-[11px]">
                  {label.area}
                </tspan>
              </text>
            ))}
          </g>

          {/* Overall width dimension */}
          <g className="stroke-muted-foreground" strokeWidth="1">
            <path d="M20 360H460M20 354V366M460 354V366" />
          </g>
          <text
            x="240"
            y="356"
            textAnchor="middle"
            className="fill-muted-foreground font-sans text-[11px] font-medium"
            paintOrder="stroke"
            stroke="var(--card)"
            strokeWidth="6"
          >
            8.80 m
          </text>
        </svg>
      </div>
    </figure>
  )
}
