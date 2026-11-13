import { SELECTION_EMISSIVE, surfaceLook } from '@/features/editor/view3d/surfaces'

interface SurfaceMaterialProps {
  color: string
  texture: string | null
  selected?: boolean
}

/** Standard material for walls and floors. Re-created when a texture is added/removed. */
export function SurfaceMaterial({ color, texture, selected = false }: SurfaceMaterialProps) {
  const look = surfaceLook(color, texture)
  return (
    <meshStandardMaterial
      key={look.map ? 'textured' : 'plain'}
      color={look.color}
      map={look.map}
      roughness={look.roughness}
      emissive={selected ? SELECTION_EMISSIVE : '#000000'}
      emissiveIntensity={selected ? 0.45 : 0}
    />
  )
}
