import { memo, useMemo } from 'react'
import type { BufferGeometry } from 'three'
import { MeshBuilder, pickId, type PickRange } from '@/features/editor/view3d/geometry/meshBuilder'
import {
  doorParts,
  windowParts,
  type OpeningMaterial,
} from '@/features/editor/view3d/geometry/openingParts'
import { SELECTION_EMISSIVE } from '@/features/editor/view3d/surfaces'
import { useDisposable } from '@/features/editor/view3d/useDisposable'
import { usePick } from '@/features/editor/view3d/usePick'
import type { Door, Wall, WindowOpening } from '@/types/project'

const LOOKS: Record<
  OpeningMaterial,
  { color: string; roughness: number; metalness: number; opacity: number }
> = {
  frame: { color: '#f5f5f4', roughness: 0.55, metalness: 0, opacity: 1 },
  leaf: { color: '#b08d64', roughness: 0.6, metalness: 0, opacity: 1 },
  glass: { color: '#bfe3f2', roughness: 0.05, metalness: 0, opacity: 0.28 },
  handle: { color: '#a1a1aa', roughness: 0.3, metalness: 0.9, opacity: 1 },
}

interface OpeningGroup {
  key: string
  material: OpeningMaterial
  selected: boolean
  geometry: BufferGeometry
  ranges: PickRange[]
}

interface Openings3DProps {
  walls: readonly Wall[]
  doors: readonly Door[]
  windows: readonly WindowOpening[]
  selectedIds: ReadonlySet<string>
}

/** Door frames and leaves (ajar on their swing side) and window frames with glass. */
export const Openings3D = memo(function Openings3D({
  walls,
  doors,
  windows,
  selectedIds,
}: Openings3DProps) {
  const pick = usePick()

  const groups = useMemo(() => {
    const wallsById = new Map(walls.map((w) => [w.id, w]))
    const parts = [
      ...doors.flatMap((door) => {
        const wall = wallsById.get(door.wallId)
        return wall ? doorParts(wall, door) : []
      }),
      ...windows.flatMap((win) => {
        const wall = wallsById.get(win.wallId)
        return wall ? windowParts(wall, win) : []
      }),
    ]
    const builders = new Map<
      string,
      { material: OpeningMaterial; selected: boolean; builder: MeshBuilder }
    >()
    for (const part of parts) {
      const selected = selectedIds.has(part.id)
      const key = `${part.material}|${selected ? 'selected' : ''}`
      let entry = builders.get(key)
      if (!entry) {
        entry = { material: part.material, selected, builder: new MeshBuilder() }
        builders.set(key, entry)
      }
      const builder = entry.builder
      builder.tag(part.id, () => {
        builder.prism(part.prism)
      })
    }
    return [...builders.entries()].map(([key, { material, selected, builder }]): OpeningGroup => ({
      key,
      material,
      selected,
      ...builder.build(),
    }))
  }, [walls, doors, windows, selectedIds])

  const geometries = useMemo(() => groups.map((g) => g.geometry), [groups])
  useDisposable(geometries)

  return (
    <group name="openings">
      {groups.map((group) => {
        const look = LOOKS[group.material]
        const glass = group.material === 'glass'
        return (
          <mesh
            key={group.key}
            geometry={group.geometry}
            castShadow={!glass}
            receiveShadow={!glass}
            renderOrder={glass ? 1 : 0}
            onClick={(event) => {
              pick(event, pickId(group.ranges, event.faceIndex))
            }}
          >
            <meshStandardMaterial
              color={look.color}
              roughness={look.roughness}
              metalness={look.metalness}
              transparent={glass}
              opacity={look.opacity}
              depthWrite={!glass}
              emissive={group.selected ? SELECTION_EMISSIVE : '#000000'}
              emissiveIntensity={group.selected ? 0.5 : 0}
            />
          </mesh>
        )
      })}
    </group>
  )
})
