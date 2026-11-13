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
import { FloorPickContext } from '@/features/editor/view3d/usePick'
import { Walls3D } from '@/features/editor/view3d/Walls3D'
import { floorElevations, roomShapesOf } from '@/features/editor/utils/floors'
import type { DetectedRoom } from '@/features/editor/utils/roomDetection'
import { planOf } from '@/lib/projects/factory'
import type { PlanData } from '@/types/project'

const NO_SELECTION: ReadonlySet<string> = new Set()

interface StoreyView {
  id: string
  plan: PlanData
  roomShapes: ReadonlyMap<string, DetectedRoom>
  elevation: number
  active: boolean
}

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
  const [scene, timeOfDay, walk] = triggers
  useEffect(() => {
    get().gl.shadowMap.needsUpdate = true
    get().invalidate()
  }, [get, scene, timeOfDay, walk])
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

/**
 * The 3D scene, generated from the plan and updated live as it changes. Floors
 * are stacked at their elevations; those above the active floor are hidden
 * (unless shown in the 3D toolbar) so it can be seen from above.
 */
export function Scene({ resetKey, lockRequestRef, onLockChange }: SceneProps) {
  const { document, floorId, data, roomShapes, selection, viewMode, timeOfDay, upperFloors } =
    useEditorStore(
      useShallow((state) => ({
        document: state.document,
        floorId: state.floorId,
        data: state.data,
        roomShapes: state.roomShapes,
        selection: state.selection,
        viewMode: state.viewMode,
        timeOfDay: state.settings.timeOfDay,
        upperFloors: state.settings.upperFloors,
      })),
    )
  const selectedIds = useMemo(() => new Set(selection), [selection])
  const walk = viewMode === 'walk'

  const storeys = useMemo((): StoreyView[] => {
    const elevations = floorElevations(document.floors)
    const activeIndex = Math.max(
      0,
      document.floors.findIndex((f) => f.id === floorId),
    )
    // Walking, the floors above are only in the way.
    const last = upperFloors && !walk ? document.floors.length - 1 : activeIndex
    return document.floors.slice(0, last + 1).map((floor, index) => {
      const active = index === activeIndex
      return {
        id: floor.id,
        plan: active ? data : planOf(document, floor.id),
        roomShapes: active ? roomShapes : roomShapesOf(floor),
        elevation: elevations[index] ?? 0,
        active,
      }
    })
  }, [document, floorId, data, roomShapes, upperFloors, walk])
  const activeStorey = storeys.find((s) => s.active)
  const elevation = activeStorey?.elevation ?? 0

  const walls = useMemo(() => storeys.flatMap((s) => s.plan.walls), [storeys])
  const furniture = useMemo(() => storeys.flatMap((s) => s.plan.furniture), [storeys])
  const bounds = useMemo(() => sceneBounds({ walls, furniture }), [walls, furniture])
  const walkBounds = useMemo(
    () => sceneBounds({ walls: data.walls, furniture: data.furniture }),
    [data.walls, data.furniture],
  )

  return (
    <>
      <ShadowUpdates triggers={[storeys, timeOfDay, walk]} />
      <Lighting
        bounds={bounds}
        timeOfDay={timeOfDay}
        furniture={data.furniture}
        rooms={data.rooms}
        roomShapes={roomShapes}
        walls={data.walls}
        indoors={walk}
        elevation={elevation}
      />
      <Ground bounds={bounds} />
      {storeys.map((storey) => (
        <FloorPickContext key={storey.id} value={storey.id}>
          <group position-y={storey.elevation}>
            <Floors3D
              rooms={storey.plan.rooms}
              roomShapes={storey.roomShapes}
              walls={storey.plan.walls}
              selectedIds={storey.active ? selectedIds : NO_SELECTION}
              ceilings={walk && storey.active}
              underside={storey.elevation > 0}
            />
            <Walls3D
              walls={storey.plan.walls}
              doors={storey.plan.doors}
              windows={storey.plan.windows}
              selectedIds={storey.active ? selectedIds : NO_SELECTION}
            />
            <Openings3D
              walls={storey.plan.walls}
              doors={storey.plan.doors}
              windows={storey.plan.windows}
              selectedIds={storey.active ? selectedIds : NO_SELECTION}
            />
            <Furniture3D
              furniture={storey.plan.furniture}
              selectedIds={storey.active ? selectedIds : NO_SELECTION}
              night={timeOfDay === 'night'}
            />
          </group>
        </FloorPickContext>
      ))}
      {walk ? (
        <WalkRig
          key={floorId}
          data={data}
          elevation={elevation}
          roomShapes={roomShapes}
          bounds={walkBounds}
          lockRequestRef={lockRequestRef}
          onLockChange={onLockChange}
        />
      ) : (
        <OrbitRig bounds={bounds} resetKey={resetKey} focusHeight={elevation} />
      )}
      <SnapshotRegistrar />
    </>
  )
}
