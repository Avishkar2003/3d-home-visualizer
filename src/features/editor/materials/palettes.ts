/** Preset colour swatches offered in the properties panel. */

export interface ColorSwatch {
  name: string
  value: string
}

export const WALL_COLORS: readonly ColorSwatch[] = [
  { name: 'White', value: '#ffffff' },
  { name: 'Off-white', value: '#f5f5f4' },
  { name: 'Light grey', value: '#e7e5e4' },
  { name: 'Greige', value: '#d6d3d1' },
  { name: 'Cream', value: '#fef3c7' },
  { name: 'Sand', value: '#e8d5b5' },
  { name: 'Sky', value: '#dbeafe' },
  { name: 'Mint', value: '#dcfce7' },
  { name: 'Sage', value: '#b5c4a8' },
  { name: 'Blush', value: '#fce7f3' },
  { name: 'Terracotta', value: '#c2704f' },
  { name: 'Navy', value: '#1e3a5f' },
  { name: 'Charcoal', value: '#3f3f46' },
]

export const FLOOR_COLORS: readonly ColorSwatch[] = [
  { name: 'Natural', value: '#d8cbb3' },
  { name: 'White', value: '#f5f5f4' },
  { name: 'Light grey', value: '#d4d4d4' },
  { name: 'Grey', value: '#a3a3a3' },
  { name: 'Slate', value: '#64748b' },
  { name: 'Beige', value: '#e7d8bd' },
  { name: 'Honey', value: '#d4a373' },
  { name: 'Brown', value: '#8b5e3c' },
  { name: 'Terracotta', value: '#b5654a' },
  { name: 'Sage', value: '#a3b18a' },
  { name: 'Navy', value: '#334e68' },
  { name: 'Black', value: '#262626' },
]

export const FURNITURE_COLORS: readonly ColorSwatch[] = [
  { name: 'White', value: '#fafafa' },
  { name: 'Light grey', value: '#d4d4d8' },
  { name: 'Grey', value: '#6b7280' },
  { name: 'Charcoal', value: '#374151' },
  { name: 'Black', value: '#1c1c1c' },
  { name: 'Beige', value: '#d6c3a5' },
  { name: 'Camel', value: '#b08d57' },
  { name: 'Brown', value: '#7c4a2d' },
  { name: 'Green', value: '#4d7c6f' },
  { name: 'Olive', value: '#7c7f3a' },
  { name: 'Blue', value: '#3b5b8c' },
  { name: 'Teal', value: '#2f7f7d' },
  { name: 'Mustard', value: '#c9a227' },
  { name: 'Rust', value: '#b5562b' },
  { name: 'Pink', value: '#d99aa5' },
]
