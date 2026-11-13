import {
  useEffect,
  useEffectEvent,
  useMemo,
  useRef,
  type ComponentRef,
  type RefObject,
} from 'react'
import { OrbitControls } from '@react-three/drei'
import { useFrame, useThree } from '@react-three/fiber'
import { toast } from 'sonner'
import { Euler, PerspectiveCamera, Vector3 } from 'three'
import type { DetectedRoom } from '@/features/editor/utils/roomDetection'
import type { SceneBounds } from '@/features/editor/view3d/sceneBounds'
import {
  isBlocked,
  mostOpenDirection,
  moveWithCollisions,
  walkObstacles,
} from '@/features/editor/view3d/walk/collision'
import { isTypingTarget } from '@/lib/dom'
import type { PlanData } from '@/types/project'

/** Scratch vector for the walk loop (avoids allocating every frame). */
const forward = new Vector3()

const ORBIT_FOV = 45
const WALK_FOV = 70
export const EYE_HEIGHT = 1.6
const BODY_RADIUS = 0.25
const WALK_SPEED = 1.8
const RUN_SPEED = 3.6

/** Radians of turn per pixel of mouse movement. */
const LOOK_SENSITIVITY = 0.0022
const MAX_PITCH = Math.PI / 2 - 0.05

function setFov(camera: unknown, fov: number) {
  if (camera instanceof PerspectiveCamera && camera.fov !== fov) {
    camera.fov = fov
    camera.updateProjectionMatrix()
  }
}

interface OrbitRigProps {
  bounds: SceneBounds
  resetKey: number
  /** Floor level of the active floor: the camera orbits around it. */
  focusHeight: number
}

/** Orbit around the plan. Frames it on mount and whenever `resetKey` changes. */
export function OrbitRig({ bounds, resetKey, focusHeight }: OrbitRigProps) {
  // The camera is read from the store when needed (not captured during render),
  // because it is mutated imperatively.
  const get = useThree((state) => state.get)
  const controls = useRef<ComponentRef<typeof OrbitControls>>(null)

  const frame = useEffectEvent(() => {
    const { camera } = get()
    const { center, radius } = bounds
    setFov(camera, ORBIT_FOV)
    camera.near = 0.05
    camera.far = radius * 40 + 500
    camera.position.set(
      center.x + radius * 0.9,
      focusHeight + radius * 1.25 + 2,
      center.y + radius * 1.5,
    )
    camera.updateProjectionMatrix()
    controls.current?.target.set(center.x, focusHeight, center.y)
    controls.current?.update()
  })
  useEffect(() => {
    frame()
  }, [resetKey])

  // Switching floors raises or lowers the view by the difference in height.
  const lastFocus = useRef(focusHeight)
  const refocus = useEffectEvent(() => {
    const shift = focusHeight - lastFocus.current
    lastFocus.current = focusHeight
    const target = controls.current?.target
    if (shift === 0 || !target) return
    const { camera } = get()
    camera.position.setY(camera.position.y + shift)
    target.set(target.x, target.y + shift, target.z)
    controls.current?.update()
    get().invalidate()
  })
  useEffect(() => {
    refocus()
  }, [focusHeight])

  return (
    <OrbitControls
      ref={controls}
      makeDefault
      enableDamping
      dampingFactor={0.12}
      minDistance={1}
      maxDistance={bounds.radius * 8 + 30}
      maxPolarAngle={Math.PI * 0.49}
    />
  )
}

interface WalkRigProps {
  data: PlanData
  /** Floor level of the floor being walked (meters). */
  elevation: number
  roomShapes: ReadonlyMap<string, DetectedRoom>
  bounds: SceneBounds
  /** Filled in by the rig: captures the mouse (call from a click handler). */
  lockRequestRef: RefObject<(() => void) | null>
  onLockChange: (locked: boolean) => void
}

const MOVE_KEYS: Record<string, [number, number]> = {
  KeyW: [0, 1],
  ArrowUp: [0, 1],
  KeyS: [0, -1],
  ArrowDown: [0, -1],
  KeyA: [-1, 0],
  ArrowLeft: [-1, 0],
  KeyD: [1, 0],
  ArrowRight: [1, 0],
}

/**
 * First-person walkthrough: mouse look (pointer lock, or dragging when the
 * browser won't capture the mouse), WASD/arrows to move, Shift to run.
 */
export function WalkRig({
  data,
  elevation,
  roomShapes,
  bounds,
  lockRequestRef,
  onLockChange,
}: WalkRigProps) {
  const get = useThree((state) => state.get)
  const pressed = useRef(new Set<string>())
  const obstacles = useMemo(
    () => walkObstacles({ walls: data.walls, doors: data.doors }),
    [data.walls, data.doors],
  )

  // Start in the middle of the largest room (or of the plan), at eye height.
  const spawn = useEffectEvent(() => {
    const largest = [...data.rooms].sort((a, b) => b.area - a.area)[0]
    const label = largest ? roomShapes.get(largest.id)?.labelPoint : undefined
    const start = label && !isBlocked(label, obstacles, BODY_RADIUS) ? label : bounds.center
    const { camera } = get()
    setFov(camera, WALK_FOV)
    camera.near = 0.05
    camera.position.set(start.x, elevation + EYE_HEIGHT, start.y)
    // Face the most open direction (the camera looks down −Z at yaw 0).
    const view = mostOpenDirection(start, obstacles)
    camera.rotation.set(0, Math.atan2(-view.x, -view.y), 0, 'YXZ')
    camera.updateProjectionMatrix()
  })
  useEffect(() => {
    spawn()
  }, [])

  // Mouse look.
  const lockChanged = useEffectEvent((locked: boolean) => {
    onLockChange(locked)
  })
  useEffect(() => {
    const element = get().gl.domElement
    const euler = new Euler(0, 0, 0, 'YXZ')
    const look = (dx: number, dy: number) => {
      const { camera } = get()
      euler.setFromQuaternion(camera.quaternion)
      euler.y -= dx * LOOK_SENSITIVITY
      euler.x = Math.max(-MAX_PITCH, Math.min(MAX_PITCH, euler.x - dy * LOOK_SENSITIVITY))
      camera.quaternion.setFromEuler(euler)
    }
    const isLocked = () => document.pointerLockElement === element
    const lockFailed = () => {
      toast.info('Mouse capture isn’t available here. Drag with the mouse to look around.', {
        id: 'pointer-lock',
      })
    }

    const onPointerLockChange = () => {
      lockChanged(isLocked())
    }
    const onMouseMove = (event: MouseEvent) => {
      if (isLocked()) look(event.movementX, event.movementY)
    }
    let drag: { x: number; y: number } | null = null
    const onPointerDown = (event: PointerEvent) => {
      if (event.button !== 0 || isLocked()) return
      drag = { x: event.clientX, y: event.clientY }
      element.setPointerCapture(event.pointerId)
    }
    const onPointerMove = (event: PointerEvent) => {
      if (!drag) return
      look(event.clientX - drag.x, event.clientY - drag.y)
      drag = { x: event.clientX, y: event.clientY }
    }
    const onPointerUp = () => {
      drag = null
    }

    document.addEventListener('pointerlockchange', onPointerLockChange)
    document.addEventListener('pointerlockerror', lockFailed)
    document.addEventListener('mousemove', onMouseMove)
    element.addEventListener('pointerdown', onPointerDown)
    element.addEventListener('pointermove', onPointerMove)
    element.addEventListener('pointerup', onPointerUp)
    element.addEventListener('pointercancel', onPointerUp)
    lockRequestRef.current = () => {
      try {
        // Returns a promise in current browsers, undefined in older ones.
        const request = element.requestPointerLock() as Promise<void> | undefined
        void request?.catch(lockFailed)
      } catch {
        lockFailed()
      }
    }
    return () => {
      document.removeEventListener('pointerlockchange', onPointerLockChange)
      document.removeEventListener('pointerlockerror', lockFailed)
      document.removeEventListener('mousemove', onMouseMove)
      element.removeEventListener('pointerdown', onPointerDown)
      element.removeEventListener('pointermove', onPointerMove)
      element.removeEventListener('pointerup', onPointerUp)
      element.removeEventListener('pointercancel', onPointerUp)
      lockRequestRef.current = null
      if (isLocked()) document.exitPointerLock()
    }
  }, [get, lockRequestRef])

  useEffect(() => {
    const keys = pressed.current
    const onKeyDown = (event: KeyboardEvent) => {
      if (isTypingTarget(event.target) || event.metaKey || event.ctrlKey) return
      if (event.code in MOVE_KEYS || event.code.startsWith('Shift')) {
        keys.add(event.code)
        if (event.code in MOVE_KEYS) event.preventDefault()
      }
    }
    const onKeyUp = (event: KeyboardEvent) => {
      keys.delete(event.code)
    }
    const clear = () => {
      keys.clear()
    }
    window.addEventListener('keydown', onKeyDown)
    window.addEventListener('keyup', onKeyUp)
    window.addEventListener('blur', clear)
    return () => {
      window.removeEventListener('keydown', onKeyDown)
      window.removeEventListener('keyup', onKeyUp)
      window.removeEventListener('blur', clear)
      keys.clear()
    }
  }, [])

  useFrame(({ camera }, delta) => {
    const keys = pressed.current
    let strafe = 0
    let ahead = 0
    for (const code of keys) {
      const move = MOVE_KEYS[code]
      if (move) {
        strafe += move[0]
        ahead += move[1]
      }
    }
    if (strafe === 0 && ahead === 0) return
    camera.getWorldDirection(forward)
    forward.y = 0
    if (forward.lengthSq() < 1e-6) return
    forward.normalize()
    // Right-hand vector on the ground plane.
    const rightX = -forward.z
    const rightZ = forward.x
    const length = Math.hypot(strafe, ahead)
    const run = keys.has('ShiftLeft') || keys.has('ShiftRight')
    const step = ((run ? RUN_SPEED : WALK_SPEED) * Math.min(delta, 0.1)) / length
    const dx = (forward.x * ahead + rightX * strafe) * step
    const dz = (forward.z * ahead + rightZ * strafe) * step
    const next = moveWithCollisions(
      { x: camera.position.x, y: camera.position.z },
      { x: dx, y: dz },
      obstacles,
      BODY_RADIUS,
    )
    camera.position.set(next.x, elevation + EYE_HEIGHT, next.y)
  })

  return null
}
