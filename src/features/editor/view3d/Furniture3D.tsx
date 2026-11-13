import { Component, memo, Suspense, useEffect, useMemo, type ReactNode } from 'react'
import { useLoader, useThree } from '@react-three/fiber'
import {
  Box3,
  BoxGeometry,
  EdgesGeometry,
  Mesh,
  Vector3,
  type Material,
  type MeshStandardMaterial,
  type Object3D,
} from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { getCatalogItem, modelUrl, type CatalogItem } from '@/features/editor/catalog/catalog'
import { buildFurnitureObject } from '@/features/editor/catalog/modelBuilder'
import { GLOW_MATERIAL, PRIMARY_MATERIAL, SLOT_MATERIALS } from '@/features/editor/catalog/slots'
import { getTexture } from '@/features/editor/materials/textures'
import { sizeOf, type FurnitureSize } from '@/features/editor/utils/furniture'
import { SELECTION_EMISSIVE, surfaceTexture } from '@/features/editor/view3d/surfaces'
import { usePick } from '@/features/editor/view3d/usePick'
import type { FurnitureItem } from '@/types/project'

const DEG = Math.PI / 180

// ---- Model sources (shared per catalog item) ----

const procedural = new Map<string, Object3D>()

/** The item's model built from its parts (used when the GLB can't be loaded). */
function proceduralModel(item: CatalogItem): Object3D {
  let model = procedural.get(item.id)
  if (!model) {
    model = buildFurnitureObject(item)
    procedural.set(item.id, model)
  }
  return model
}

interface Fit {
  center: Vector3
  min: Vector3
  size: Vector3
}

const fits = new WeakMap<Object3D, Fit>()

/** Bounding box of a model, so any GLB can be scaled to the item's size. */
function modelFit(model: Object3D): Fit {
  let fit = fits.get(model)
  if (!fit) {
    const box = new Box3().setFromObject(model)
    const size = box.getSize(new Vector3())
    fit = {
      center: box.getCenter(new Vector3()),
      min: box.min.clone(),
      size: new Vector3(Math.max(size.x, 1e-3), Math.max(size.y, 1e-3), Math.max(size.z, 1e-3)),
    }
    fits.set(model, fit)
  }
  return fit
}

// ---- Rendering ----

interface ModelProps {
  item: FurnitureItem
  size: FurnitureSize
  night: boolean
}

/**
 * A clone of the shared model (geometry stays shared), scaled to the item's
 * size, with the "primary" material recoloured/retextured and lamp shades lit
 * at night. Cloned materials are disposed with the component.
 */
function PreparedModel({ source, item, size, night }: ModelProps & { source: Object3D }) {
  const catalog = getCatalogItem(item.itemId)
  const color = item.color ?? catalog?.defaultColor ?? '#9ca3af'
  const texture = getTexture(item.texture)

  const prepared = useMemo(() => {
    const clone = source.clone(true)
    const owned: Material[] = []
    clone.traverse((child) => {
      if (!(child instanceof Mesh)) return
      const original = child.material as MeshStandardMaterial
      child.castShadow = !original.transparent
      child.receiveShadow = true
      if (original.name === PRIMARY_MATERIAL) {
        const material = original.clone()
        const map = texture ? surfaceTexture(texture.id) : null
        material.color.set(texture && !texture.tintable ? '#ffffff' : color)
        material.map = map
        if (texture) material.roughness = texture.roughness
        material.needsUpdate = true
        owned.push(material)
        child.material = material
      } else if (original.name === GLOW_MATERIAL && night) {
        const material = original.clone()
        material.emissive.set(SLOT_MATERIALS.lampshade.emissive ?? '#ffcf87')
        material.emissiveIntensity = 1.6
        owned.push(material)
        child.material = material
      }
    })
    return { clone, owned }
  }, [source, color, texture, night])

  useEffect(
    () => () => {
      for (const material of prepared.owned) material.dispose()
    },
    [prepared],
  )

  // A model that finished loading (or changed) casts new shadows.
  const get = useThree((state) => state.get)
  useEffect(() => {
    get().gl.shadowMap.needsUpdate = true
    get().invalidate()
  }, [get, prepared])

  const fit = modelFit(source)
  return (
    <group scale={[size.width / fit.size.x, size.height / fit.size.y, size.depth / fit.size.z]}>
      <primitive object={prepared.clone} position={[-fit.center.x, -fit.min.y, -fit.center.z]} />
    </group>
  )
}

function GltfModel({ catalog, ...props }: ModelProps & { catalog: CatalogItem }) {
  const gltf = useLoader(GLTFLoader, modelUrl(catalog.id))
  return <PreparedModel source={gltf.scene} {...props} />
}

function ProceduralModel({ catalog, ...props }: ModelProps & { catalog: CatalogItem }) {
  return <PreparedModel source={proceduralModel(catalog)} {...props} />
}

/** Grey box for unknown items and while a model loads. */
function PlaceholderBox({ size, loading = false }: { size: FurnitureSize; loading?: boolean }) {
  return (
    <mesh position={[0, size.height / 2, 0]} castShadow={!loading}>
      <boxGeometry args={[size.width, size.height, size.depth]} />
      <meshStandardMaterial
        color="#a3a3a3"
        transparent={loading}
        opacity={loading ? 0.35 : 1}
        roughness={0.9}
      />
    </mesh>
  )
}

const edges = new EdgesGeometry(new BoxGeometry(1, 1, 1))

/** Blue outline around a selected item. */
function SelectionBox({ size }: { size: FurnitureSize }) {
  return (
    <lineSegments
      geometry={edges}
      position={[0, size.height / 2, 0]}
      scale={[size.width + 0.04, size.height + 0.04, size.depth + 0.04]}
      renderOrder={2}
    >
      <lineBasicMaterial color={SELECTION_EMISSIVE} depthTest={false} transparent />
    </lineSegments>
  )
}

/** Falls back to the procedural model if the GLB fails to load or parse. */
class ModelBoundary extends Component<
  { fallback: ReactNode; children: ReactNode },
  { failed: boolean }
> {
  override state = { failed: false }

  static getDerivedStateFromError(): { failed: boolean } {
    return { failed: true }
  }

  override componentDidCatch(error: unknown) {
    console.warn('Furniture model failed to load; using the built-in model instead.', error)
  }

  override render() {
    return this.state.failed ? this.props.fallback : this.props.children
  }
}

const FurnitureObject = memo(function FurnitureObject({
  item,
  selected,
  night,
}: {
  item: FurnitureItem
  selected: boolean
  night: boolean
}) {
  const pick = usePick()
  const catalog = getCatalogItem(item.itemId)
  const size = sizeOf(item)
  const props = { item, size, night }
  return (
    <group
      position={[item.x, 0, item.y]}
      rotation={[0, -item.rotation * DEG, 0]}
      onClick={(event) => {
        pick(event, item.id)
      }}
    >
      {catalog ? (
        <ModelBoundary key={catalog.id} fallback={<ProceduralModel catalog={catalog} {...props} />}>
          <Suspense fallback={<PlaceholderBox size={size} loading />}>
            <GltfModel catalog={catalog} {...props} />
          </Suspense>
        </ModelBoundary>
      ) : (
        <PlaceholderBox size={size} />
      )}
      {selected ? <SelectionBox size={size} /> : null}
    </group>
  )
})

interface Furniture3DProps {
  furniture: readonly FurnitureItem[]
  selectedIds: ReadonlySet<string>
  night: boolean
}

/** Every placed item, each a lazily loaded GLB scaled to its size. */
export const Furniture3D = memo(function Furniture3D({
  furniture,
  selectedIds,
  night,
}: Furniture3DProps) {
  return (
    <group name="furniture">
      {furniture.map((item) => (
        <FurnitureObject
          key={item.id}
          item={item}
          selected={selectedIds.has(item.id)}
          night={night}
        />
      ))}
    </group>
  )
})
