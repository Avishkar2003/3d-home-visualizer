import { memo, useMemo } from 'react'
import { MeshBuilder, pickId, type PickRange } from '@/features/editor/view3d/geometry/meshBuilder'
import { planWallPrisms } from '@/features/editor/view3d/geometry/wallSolids'
import { SurfaceMaterial } from '@/features/editor/view3d/SurfaceMaterial'
import { useDisposable } from '@/features/editor/view3d/useDisposable'
import { usePick } from '@/features/editor/view3d/usePick'
import type { Door, Wall, WindowOpening } from '@/types/project'
import type { BufferGeometry } from 'three'

interface WallGroup {
  key: string
  color: string
  texture: string | null
  selected: boolean
  geometry: BufferGeometry
  ranges: PickRange[]
}

interface Walls3DProps {
  walls: readonly Wall[]
  doors: readonly Door[]
  windows: readonly WindowOpening[]
  selectedIds: ReadonlySet<string>
}

/**
 * All walls, with doors and windows cut out. Walls sharing a look are merged
 * into one mesh (few draw calls even with hundreds of walls); clicks are mapped
 * back to the wall through per-triangle pick ranges.
 */
export const Walls3D = memo(function Walls3D({ walls, doors, windows, selectedIds }: Walls3DProps) {
  const pick = usePick()
  const prisms = useMemo(() => planWallPrisms(walls, doors, windows), [walls, doors, windows])

  const groups = useMemo(() => {
    const builders = new Map<
      string,
      { look: Omit<WallGroup, 'geometry' | 'ranges'>; builder: MeshBuilder }
    >()
    for (const wall of walls) {
      const selected = selectedIds.has(wall.id)
      const key = `${wall.color}|${wall.texture ?? ''}|${selected ? 'selected' : ''}`
      let entry = builders.get(key)
      if (!entry) {
        entry = {
          look: { key, color: wall.color, texture: wall.texture, selected },
          builder: new MeshBuilder(),
        }
        builders.set(key, entry)
      }
      const builder = entry.builder
      builder.tag(wall.id, () => {
        for (const prism of prisms.get(wall.id) ?? []) builder.prism(prism)
      })
    }
    return [...builders.values()].map(({ look, builder }): WallGroup => ({
      ...look,
      ...builder.build(),
    }))
  }, [walls, prisms, selectedIds])

  const geometries = useMemo(() => groups.map((g) => g.geometry), [groups])
  useDisposable(geometries)

  return (
    <group name="walls">
      {groups.map((group) => (
        <mesh
          key={group.key}
          geometry={group.geometry}
          castShadow
          receiveShadow
          onClick={(event) => {
            pick(event, pickId(group.ranges, event.faceIndex))
          }}
        >
          <SurfaceMaterial color={group.color} texture={group.texture} selected={group.selected} />
        </mesh>
      ))}
    </group>
  )
})
