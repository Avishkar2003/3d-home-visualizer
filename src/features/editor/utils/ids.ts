export type EntityPrefix = 'wall' | 'door' | 'window' | 'room' | 'item' | 'floor'

/** Unique, readable entity IDs such as "wall_3f9c2a1b7d". IDs are unique across entity types. */
export function createId(prefix: EntityPrefix): string {
  return `${prefix}_${crypto.randomUUID().replaceAll('-', '').slice(0, 12)}`
}
