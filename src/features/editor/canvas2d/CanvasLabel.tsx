import { Label, Tag, Text } from 'react-konva'
import { CANVAS_COLORS } from '@/features/editor/canvas2d/colors'
import type { Point } from '@/features/editor/utils/geometry'

interface CanvasLabelProps {
  at: Point
  text: string
  /** Current zoom (pixels per meter), so the label keeps a constant on-screen size. */
  scale: number
  color?: string
  background?: string
  /** Screen-pixel offsets from `at`. */
  offsetX?: number
  offsetY?: number
  /** `end`: the label sits to the left of `at` instead of centred on it. */
  align?: 'center' | 'end'
}

/** A small pill label centred on a world point, readable at any zoom. */
export function CanvasLabel({
  at,
  text,
  scale,
  color = CANVAS_COLORS.labelText,
  background = CANVAS_COLORS.labelBackground,
  offsetX = 0,
  offsetY = 0,
  align = 'center',
}: CanvasLabelProps) {
  const fontSize = 11 / scale
  const padding = 4 / scale
  // Approximate width for centring (Geist digits ≈ 0.58em).
  const width = text.length * fontSize * 0.58 + padding * 2
  return (
    <Label
      x={at.x + offsetX / scale - (align === 'end' ? width : width / 2)}
      y={at.y + offsetY / scale - (fontSize + padding * 2) / 2}
      listening={false}
    >
      <Tag fill={background} cornerRadius={4 / scale} />
      <Text
        text={text}
        fontSize={fontSize}
        padding={padding}
        fontFamily="Geist Variable, ui-sans-serif, system-ui, sans-serif"
        fill={color}
      />
    </Label>
  )
}
