import { useMemo } from 'react'
import { Ban } from 'lucide-react'
import { textureSwatchUrl } from '@/features/editor/materials/textureCanvas'
import { getTexture, texturesFor, type TextureKind } from '@/features/editor/materials/textures'
import { cn } from '@/lib/utils'

interface MaterialPickerProps {
  id: string
  label: string
  kind: TextureKind
  /** Texture ID, or null for a plain colour. */
  value: string | null
  onChange: (textureId: string | null) => void
  /** Label of the "no texture" choice. */
  plainLabel?: string
}

function Swatch({ textureId }: { textureId: string }) {
  const url = useMemo(() => textureSwatchUrl(textureId), [textureId])
  const texture = getTexture(textureId)
  return url ? (
    <img src={url} alt="" className="size-full rounded-[inherit] object-cover" />
  ) : (
    <span
      className="size-full rounded-[inherit]"
      style={{ backgroundColor: texture?.baseColor }}
      aria-hidden="true"
    />
  )
}

/** Grid of material swatches (a radio group) for one kind of surface. */
export function MaterialPicker({
  id,
  label,
  kind,
  value,
  onChange,
  plainLabel = 'Plain colour',
}: MaterialPickerProps) {
  const textures = texturesFor(kind)
  const selected = getTexture(value)
  const options = [
    { id: null, name: plainLabel },
    ...textures.map((t) => ({ id: t.id, name: t.name })),
  ]

  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between gap-2">
        <span id={`${id}-label`} className="text-xs text-muted-foreground">
          {label}
        </span>
        <span className="truncate text-xs font-medium">{selected?.name ?? plainLabel}</span>
      </div>
      <div role="radiogroup" aria-labelledby={`${id}-label`} className="grid grid-cols-5 gap-1.5">
        {options.map((option) => {
          const checked = option.id === (selected?.id ?? null)
          return (
            <button
              key={option.id ?? 'plain'}
              type="button"
              role="radio"
              aria-checked={checked}
              aria-label={option.name}
              title={option.name}
              onClick={() => {
                if (!checked) onChange(option.id)
              }}
              className={cn(
                'grid aspect-square place-items-center overflow-hidden rounded-md border bg-muted outline-none focus-visible:ring-3 focus-visible:ring-ring/60',
                checked && 'ring-2 ring-primary ring-offset-1 ring-offset-card',
              )}
            >
              {option.id ? (
                <Swatch textureId={option.id} />
              ) : (
                <Ban className="size-4 text-muted-foreground" aria-hidden="true" />
              )}
            </button>
          )
        })}
      </div>
    </div>
  )
}
