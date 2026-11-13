import { useEffect, useMemo, type RefObject } from 'react'
import { useThree } from '@react-three/fiber'
import { useShallow } from 'zustand/react/shallow'
import { useEditorStore, useEditorStoreApi } from '@/features/editor/store/context'
import { OrbitRig, WalkRig } from '@/features/editor/view3d/CameraRigs'
import { Floors3D } from '@/features/editor/view3d/Floors3D'
import { Furniture3D } from '@/features/editor/view3d/Furniture3D'
import { Lighting } from '@/features/editor/view3d/Lighting'
import { Openings3D } from '@/features/editor/view3d/Openings3D'
import { sceneBounds, type SceneBounds } from '@/features/editor/view3d/sceneBounds'
import { renderSnapshot } from '@/features/editor/view3d/snapshot'
import { Walls3D } from '@/features/editor/view3d/Walls3D'

const GROUND_COLOR = '#b9c3a8'

function Ground({ bounds }: { bounds: SceneBounds }) {
  const size = bounds.radius * 12 + 200
  return (
    <mesh
      rotation-x={-Math.PI / 2}
      position={[bounds.center.x, -0.01, bounds.center.y]}
      receiveShadow
    >
      <planeGeometry args={[size, size]} />
      <meshStandardMaterial color={GROUND_COLOR} roughness={1} />
    </mesh>
  )
}

/**
 * Shadows only change when the scene does, not when the camera moves, so the
 * shadow map is re-rendered on demand (halves the work while orbiting or
 * walking). Anything that changes the scene calls `refreshShadows`.
 */
function ShadowUpdates({ triggers }: { triggers: readonly unknown[] }) {
  // The renderer is read from the store, not captured during render, because
  // its settings are changed imperatively.
  const get = useThree((state) => state.get)
  useEffect(() => {
    const { gl } = get()
    gl.shadowMap.autoUpdate = false
    return () => {
      gl.shadowMap.autoUpdate = true
    }
  }, [get])
  const [data, timeOfDay, walk] = triggers
  useEffect(() => {
    get().gl.shadowMap.needsUpdate = true
    get().invalidate()
  }, [get, data, timeOfDay, walk])
  return null
}

/** Lets the export dialog render 3D snapshots while the 3D view is open. */
function SnapshotRegistrar() {
  const api = useEditorStoreApi()
  const gl = useThree((state) => state.gl)
  const scene = useThree((state) => state.scene)
  const camera = useThree((state) => state.camera)
  const invalidate = useThree((state) => state.invalidate)
  useEffect(() => {
    api.getState().setSnapshotter((options) =>
      renderSnapshot(gl, scene, camera, options).finally(() => {
        invalidate()
      }),
    )
    return () => {
      api.getState().setSnapshotter(null)
    }
  }, [api, gl, scene, camera, invalidate])
  return null
}

interface SceneProps {
  resetKey: number
  lockRequestRef: RefObject<(() => void) | null>
  onLockChange: (locked: boolean) => void
}

/** The 3D scene, generated from the plan and updated live as it changes. */
export function Scene({ resetKey, lockRequestRef, onLockChange }: SceneProps) {
  const { data, roomShapes, selection, viewMode, timeOfDay } = useEditorStore(
    useShallow((state) => ({
      data: state.data,
      roomShapes: state.roomShapes,
      selection: state.selection,
      viewMode: state.viewMode,
      timeOfDay: state.settings.timeOfDay,
    })),
  )
  const selectedIds = useMemo(() => new Set(selection), [selection])
  const { walls, furniture } = data
  const bounds = useMemo(() => sceneBounds({ walls, furniture }), [walls, furniture])
  const walk = viewMode === 'walk'

  return (
    <>
      <ShadowUpdates triggers={[data, timeOfDay, walk]} />
      <Lighting
        bounds={bounds}
        timeOfDay={timeOfDay}
        furniture={data.furniture}
        rooms={data.rooms}
        roomShapes={roomShapes}
        walls={data.walls}
        indoors={walk}
      />
      <Ground bounds={bounds} />
      <Floors3D
        rooms={data.rooms}
        roomShapes={roomShapes}
        walls={data.walls}
        selectedIds={selectedIds}
        ceilings={walk}
      />
      <Walls3D
        walls={data.walls}
        doors={data.doors}
        windows={data.windows}
        selectedIds={selectedIds}
      />
      <Openings3D
        walls={data.walls}
        doors={data.doors}
        windows={data.windows}
        selectedIds={selectedIds}
      />
      <Furniture3D
        furniture={data.furniture}
        selectedIds={selectedIds}
        night={timeOfDay === 'night'}
      />
      {walk ? (
        <WalkRig
          data={data}
          roomShapes={roomShapes}
          bounds={bounds}
          lockRequestRef={lockRequestRef}
          onLockChange={onLockChange}
        />
      ) : (
        <OrbitRig bounds={bounds} resetKey={resetKey} />
      )}
      <SnapshotRegistrar />
    </>
  )
}
