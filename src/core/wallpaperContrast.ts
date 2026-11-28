import { relativeLuminance } from './luminance'
import type { Color } from './luminance'

const dark: Color = { r: 0, g: 0, b: 0, a: 1 }
const light: Color = { r: 255, g: 255, b: 255, a: 1 }

function mix(from: Color, to: Color, weight: number): Color {
  return {
    r: Math.round(from.r + (to.r - from.r) * weight),
    g: Math.round(from.g + (to.g - from.g) * weight),
    b: Math.round(from.b + (to.b - from.b) * weight),
    a: from.a,
  }
}

export function readableWallpaperTint(tint: Color, opacity: number, text: Color | null, muted: Color | null): Color {
  const coverage = opacity * tint.a
  if (!text || coverage < 0.65) return tint

  const ink = relativeLuminance(text)
  const pivot = (Math.sqrt(21) - 1) * 0.05
  const toward = ink >= pivot ? dark : light
  const backgrounds = [dark, light]
  const readable = (candidate: Color, foreground: Color) => backgrounds.every((pixel) => {
    const backdrop = mix(pixel, candidate, coverage)
    const a = relativeLuminance(backdrop)
    const b = relativeLuminance(mix(backdrop, foreground, foreground.a))
    return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05) >= 4.5
  })

  let primary: Color | undefined
  for (let step = 0; step <= 20; step++) {
    const candidate = mix(tint, toward, step / 20)
    if (!readable(candidate, text)) continue
    primary ??= candidate
    if (!muted || readable(candidate, muted)) return candidate
  }
  return primary ?? tint
}
