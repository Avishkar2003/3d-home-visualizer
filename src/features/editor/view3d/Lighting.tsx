import { memo, useLayoutEffect, useMemo, useRef } from 'react'
import { Sky, Stars } from '@react-three/drei'
import type { DirectionalLight } from 'three'
import type { TimeOfDay } from '@/features/editor/store/editorStore'
import type { DetectedRoom } from '@/features/editor/utils/roomDetection'
import { LAMP_COLOR, nightLights, ROOM_LIGHT_COLOR } from '@/features/editor/view3d/nightLights'
import type { SceneBounds } from '@/features/editor/view3d/sceneBounds'
import type { FurnitureItem, Room, Wall } from '@/types/project'

interface LightingProps {
  bounds: SceneBounds
  timeOfDay: TimeOfDay
  furniture: readonly FurnitureItem[]
  rooms: readonly Room[]
  roomShapes: ReadonlyMap<string, DetectedRoom>
  walls: readonly Wall[]
  /** Walkthrough: brighter fill light (rooms have ceilings). */
  indoors: boolean
  /** Floor level of the rooms and lamps that get night lights (the active floor). */
  elevation?: number
}

/** Sun or moon (with shadows framed to the plan), sky, ground fill and night lights. */
export const Lighting = memo(function Lighting({
  bounds,
  timeOfDay,
  furniture,
  rooms,
  roomShapes,
  walls,
  indoors,
  elevation = 0,
}: LightingProps) {
  const night = timeOfDay === 'night'
  const light = useRef<DirectionalLight>(null)
  const { center, radius } = bounds
  const sun: [number, number, number] = [
    center.x - radius * 0.7,
    radius * 1.6 + 6,
    center.y + radius * 0.55,
  ]

  // Aim the light at the plan and fit its shadow camera around it.
  useLayoutEffect(() => {
    const current = light.current
    if (!current) return
    current.target.position.set(center.x, 0, center.y)
    current.target.updateMatrixWorld()
    const camera = current.shadow.camera
    const extent = radius * 1.25 + 1
    camera.left = -extent
    camera.right = extent
    camera.top = extent
    camera.bottom = -extent
    camera.near = 0.5
    camera.far = radius * 6 + 30
    camera.updateProjectionMatrix()
    current.shadow.needsUpdate = true
  }, [center.x, center.y, radius, night])

  const lights = useMemo(
    () => (night ? nightLights(furniture, rooms, roomShapes, walls) : []),
    [night, furniture, rooms, roomShapes, walls],
  )

  return (
    <>
      {night ? (
        <>
          <color attach="background" args={['#0b1220']} />
          <Stars radius={150} depth={60} count={2500} factor={4} fade speed={0} />
          <hemisphereLight args={['#334155', '#0f172a', indoors ? 0.5 : 0.35]} />
        </>
      ) : (
        <>
          <Sky
            distance={4500}
            sunPosition={sun}
            turbidity={5}
            rayleigh={1.2}
            mieCoefficient={0.004}
          />
          {/* Indoors, floors bounce light up onto ceilings: use a light ground colour. */}
          <hemisphereLight
            args={[
              indoors ? '#f4f1ea' : '#e0ecff',
              indoors ? '#d9cfc0' : '#9a9a86',
              indoors ? 1.6 : 1.1,
            ]}
          />
        </>
      )}
      <directionalLight
        ref={light}
        position={sun}
        color={night ? '#9db4ff' : '#fff1dc'}
        intensity={night ? 0.35 : 2.4}
        castShadow
        shadow-mapSize={[2048, 2048]}
        shadow-bias={-0.0005}
        shadow-normalBias={0.03}
      />
      <group position-y={elevation}>
        {lights.map((spec) => (
          <pointLight
            key={spec.key}
            position={spec.position}
            color={spec.kind === 'lamp' ? LAMP_COLOR : ROOM_LIGHT_COLOR}
            intensity={spec.intensity}
            distance={spec.distance}
            decay={2}
          />
        ))}
      </group>
    </>
  )
})
