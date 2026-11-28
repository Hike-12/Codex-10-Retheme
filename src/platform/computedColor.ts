import { parseColor } from '../core/luminance'
import type { Color } from '../core/luminance'

export function computedColorReader(document: Document): (value: string) => Color | null {
  let context: CanvasRenderingContext2D | null | undefined
  const colors = new Map<string, Color | null>()

  return (value) => {
    if (colors.has(value)) return colors.get(value) ?? null
    const direct = parseColor(value)
    if (direct || !value.includes('(')) {
      if (colors.size < 512) colors.set(value, direct)
      return direct
    }
    if (context === undefined) {
      const canvas = document.createElement('canvas')
      canvas.width = canvas.height = 1
      context = canvas.getContext('2d', { willReadFrequently: true })
    }
    if (!context) return null
    context.clearRect(0, 0, 1, 1)
    context.fillStyle = 'transparent'
    context.fillStyle = value
    context.fillRect(0, 0, 1, 1)
    const [r = 0, g = 0, b = 0, a = 0] = context.getImageData(0, 0, 1, 1).data
    const result = { r, g, b, a: a / 255 }
    if (colors.size < 512) colors.set(value, result)
    return result
  }
}
