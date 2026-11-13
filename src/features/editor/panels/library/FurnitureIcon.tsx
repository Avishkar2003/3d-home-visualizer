import { memo } from 'react'
import { planSymbol, type CatalogItem } from '@/features/editor/catalog/catalog'

const STROKE = 'rgba(10, 10, 10, 0.55)'

/** The item's top-down plan symbol as an SVG icon. */
export const FurnitureIcon = memo(function FurnitureIcon({
  item,
  className,
}: {
  item: CatalogItem
  className?: string
}) {
  const shapes = planSymbol(item, item.defaultColor)
  const pad = Math.max(item.width, item.depth) * 0.06
  const strokeWidth = Math.max(item.width, item.depth) * 0.012
  return (
    <svg
      viewBox={`${-item.width / 2 - pad} ${-item.depth / 2 - pad} ${item.width + pad * 2} ${item.depth + pad * 2}`}
      preserveAspectRatio="xMidYMid meet"
      className={className}
      aria-hidden="true"
    >
      {shapes.map((s, index) =>
        s.kind === 'ellipse' ? (
          <ellipse
            key={index}
            cx={s.x}
            cy={s.y}
            rx={s.w / 2}
            ry={s.d / 2}
            fill={s.color}
            stroke={STROKE}
            strokeWidth={strokeWidth}
          />
        ) : (
          <rect
            key={index}
            x={s.x - s.w / 2}
            y={s.y - s.d / 2}
            width={s.w}
            height={s.d}
            rx={Math.min(s.radius, s.w / 2, s.d / 2)}
            fill={s.color}
            stroke={STROKE}
            strokeWidth={strokeWidth}
          />
        ),
      )}
    </svg>
  )
})
