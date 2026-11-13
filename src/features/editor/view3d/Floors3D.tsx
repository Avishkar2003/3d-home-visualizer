import { memo, useMemo } from 'react'
import type { BufferGeometry } from 'three'
import type { DetectedRoom } from '@/features/editor/utils/roomDetection'
import { MeshBuilder, pickId, type PickRange } from '@/features/editor/view3d/geometry/meshBuilder'
import { SurfaceMaterial } from '@/features/editor/view3d/SurfaceMaterial'
import { useDisposable } from '@/features/editor/view3d/useDisposable'
import { usePick } from '@/features/editor/view3d/usePick'
import type { Room, Wall } from '@/types/project'

/** Floors sit a hair above the ground so they never flicker against it. */
const FLOOR_HEIGHT = 0.004
const CEILING_COLOR = '#f5f5f4'

interface FloorGroup {
  key: string
  color: string
  texture: string | null
  selected: boolean
  geometry: BufferGeometry
  ranges: PickRange[]
}

interface Floors3DProps {
  rooms: readonly Room[]
  roomShapes: ReadonlyMap<string, DetectedRoom>
  walls: readonly Wall[]
  selectedIds: ReadonlySet<string>
  /** Walkthrough: close rooms with ceilings (they cast shadows, so interiors are lit by windows). */
  ceilings: boolean
  /** Upper floors: give each floor a ceiling-coloured underside, seen from the floor below. */
  underside?: boolean
}

/**
 * Room floors (merged by material; clicks select the room) and, in
 * walkthrough mode, ceilings at the height of each room's lowest wall.
 * Floors run to the wall centrelines; walls cover the edges.
 */
export const Floors3D = memo(function Floors3D({
  rooms,
  roomShapes,
  walls,
  selectedIds,
  ceilings,
  underside = false,
}: Floors3DProps) {
  const pick = usePick()

  const groups = useMemo(() => {
    const builders = new Map<
      string,
      { look: Omit<FloorGroup, 'geometry' | 'ranges'>; builder: MeshBuilder }
    >()
    for (const room of rooms) {
      const shape = roomShapes.get(room.id)
      if (!shape) continue
      const selected = selectedIds.has(room.id)
      const key = `${room.floorColor}|${room.floorTexture ?? ''}|${selected ? 'selected' : ''}`
      let entry = builders.get(key)
      if (!entry) {
        entry = {
          look: { key, color: room.floorColor, texture: room.floorTexture, selected },
          builder: new MeshBuilder(),
        }
        builders.set(key, entry)
      }
      const builder = entry.builder
      builder.tag(room.id, () => {
        builder.polygon(shape.polygon, FLOOR_HEIGHT, 'up')
      })
    }
    return [...builders.values()].map(({ look, builder }): FloorGroup => ({
      ...look,
      ...builder.build(),
    }))
  }, [rooms, roomShapes, selectedIds])

  const ceiling = useMemo(() => {
    if (!ceilings) return null
    const heights = new Map(walls.map((w) => [w.id, w.height]))
    const builder = new MeshBuilder()
    for (const room of rooms) {
      const shape = roomShapes.get(room.id)
      if (!shape) continue
      const roomHeights = room.wallIds.map((id) => heights.get(id) ?? Infinity)
      const height = Math.min(...roomHeights)
      if (Number.isFinite(height)) builder.polygon(shape.polygon, height, 'down')
    }
    return builder.build().geometry
  }, [ceilings, rooms, roomShapes, walls])

  const bottom = useMemo(() => {
    if (!underside) return null
    const builder = new MeshBuilder()
    for (const room of rooms) {
      const shape = roomShapes.get(room.id)
      if (shape) builder.polygon(shape.polygon, 0, 'down')
    }
    return builder.build().geometry
  }, [underside, rooms, roomShapes])

  const geometries = useMemo(
    () => [
      ...groups.map((g) => g.geometry),
      ...(ceiling ? [ceiling] : []),
      ...(bottom ? [bottom] : []),
    ],
    [groups, ceiling, bottom],
  )
  useDisposable(geometries)

  return (
    <group name="floors">
      {groups.map((group) => (
        <mesh
          key={group.key}
          geometry={group.geometry}
          receiveShadow
          onClick={(event) => {
            pick(event, pickId(group.ranges, event.faceIndex))
          }}
        >
          <SurfaceMaterial color={group.color} texture={group.texture} selected={group.selected} />
        </mesh>
      ))}
      {ceiling ? (
        <mesh geometry={ceiling} castShadow receiveShadow>
          <meshStandardMaterial color={CEILING_COLOR} roughness={0.95} />
        </mesh>
      ) : null}
      {bottom ? (
        <mesh geometry={bottom} castShadow receiveShadow>
          <meshStandardMaterial color={CEILING_COLOR} roughness={0.95} />
        </mesh>
      ) : null}
    </group>
  )
})
