import {
  BoxGeometry,
  CylinderGeometry,
  Float32BufferAttribute,
  Group,
  Mesh,
  MeshStandardMaterial,
  SphereGeometry,
  type BufferGeometry,
} from 'three'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import { mergeGeometries, mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { CATALOG_ITEMS } from '@/features/editor/catalog/items'
import { materialName, SLOT_MATERIALS } from '@/features/editor/catalog/slots'
import type { CatalogItem, FurniturePart } from '@/features/editor/catalog/types'

export { CATALOG_ITEMS }

/*
 * Builds an item's 3D model from its parts. Used offline to generate the GLB
 * files in public/models (scripts/generate-models.mjs) and at runtime as a
 * fallback when a model file can't be loaded.
 *
 * Model space: Y up, origin at the item's centre on the floor, plan x → X,
 * plan y → Z (the item's front faces +Z), meters.
 */

const RADIAL_SEGMENTS = 24

/**
 * Replaces UVs with a box projection in meters (u, v = the two coordinates
 * across the face's dominant normal axis), so textures tile at real scale.
 */
export function applyMeterUvs(geometry: BufferGeometry): void {
  const position = geometry.getAttribute('position')
  const normal = geometry.getAttribute('normal')
  const uvs = new Float32Array(position.count * 2)
  for (let i = 0; i < position.count; i += 1) {
    const nx = Math.abs(normal.getX(i))
    const ny = Math.abs(normal.getY(i))
    const nz = Math.abs(normal.getZ(i))
    const x = position.getX(i)
    const y = position.getY(i)
    const z = position.getZ(i)
    if (nx >= ny && nx >= nz) {
      uvs[i * 2] = z
      uvs[i * 2 + 1] = y
    } else if (ny >= nz) {
      uvs[i * 2] = x
      uvs[i * 2 + 1] = z
    } else {
      uvs[i * 2] = x
      uvs[i * 2 + 1] = y
    }
  }
  geometry.setAttribute('uv', new Float32BufferAttribute(uvs, 2))
}

/** Geometry of one part, placed in model space (indexed, meter UVs). */
export function partGeometry(part: FurniturePart): BufferGeometry {
  let geometry: BufferGeometry
  if (part.shape === 'box') {
    const radius = Math.min(part.radius ?? 0, part.w / 2, part.h / 2, part.d / 2)
    geometry =
      radius > 0.002
        ? new RoundedBoxGeometry(part.w, part.h, part.d, 2, radius)
        : new BoxGeometry(part.w, part.h, part.d)
  } else {
    geometry =
      part.shape === 'cylinder'
        ? new CylinderGeometry(0.5 * (part.taper ?? 1), 0.5, 1, RADIAL_SEGMENTS)
        : new SphereGeometry(0.5, 20, 14)
    if (part.axis === 'x') geometry.rotateZ(Math.PI / 2)
    else if (part.axis === 'y') geometry.rotateX(Math.PI / 2)
    geometry.scale(part.w, part.h, part.d)
  }
  geometry.translate(part.x, part.z + part.h / 2, part.y)
  applyMeterUvs(geometry)
  if (geometry.index) return geometry
  // RoundedBoxGeometry is non-indexed: share identical vertices (≈4× smaller).
  const indexed = mergeVertices(geometry)
  geometry.dispose()
  return indexed
}

/** Colour of a part before the user's colour is applied. */
function partColor(item: CatalogItem, part: FurniturePart): string {
  if (part.slot === 'primary') return item.defaultColor
  return part.color ?? SLOT_MATERIALS[part.slot].color
}

/**
 * The item as a three.js Group with one mesh per material (parts sharing a
 * material are merged, keeping draw calls low). Mesh and material names are
 * the slot names from `materialName`, so the renderer can recolour "primary"
 * and light up "lampshade" at night.
 */
export function buildFurnitureObject(item: CatalogItem): Group {
  const groups = new Map<string, { part: FurniturePart; geometries: BufferGeometry[] }>()
  for (const part of item.parts) {
    const name = materialName(part.slot, part.color)
    const group = groups.get(name) ?? { part, geometries: [] }
    group.geometries.push(partGeometry(part))
    groups.set(name, group)
  }

  const root = new Group()
  root.name = item.id
  for (const [name, { part, geometries }] of groups) {
    const merged = mergeGeometries(geometries) as BufferGeometry | null
    for (const geometry of geometries) geometry.dispose()
    if (!merged) continue
    const look = SLOT_MATERIALS[part.slot]
    const material = new MeshStandardMaterial({
      name,
      color: partColor(item, part),
      roughness: look.roughness,
      metalness: look.metalness,
      transparent: look.opacity < 1,
      opacity: look.opacity,
    })
    const mesh = new Mesh(merged, material)
    mesh.name = name
    root.add(mesh)
  }
  return root
}
