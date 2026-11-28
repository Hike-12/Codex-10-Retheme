import { parseColor, relativeLuminance } from './luminance'
import type { Color } from './luminance'
import type { ThemeTokens } from './types'

const white = { r: 255, g: 255, b: 255, a: 1 }
const black = { r: 0, g: 0, b: 0, a: 1 }

export function colorHex(color: Color): string {
  return '#' + [color.r, color.g, color.b].map((value) => Math.round(value).toString(16).padStart(2, '0')).join('')
}

function mix(base: Color, ink: Color, ratio: number): Color {
  const channel = (from: number, to: number) => Math.round(from + (to - from) * ratio)
  return { r: channel(base.r, ink.r), g: channel(base.g, ink.g), b: channel(base.b, ink.b), a: 1 }
}

function contrast(a: Color, b: Color): number {
  const x = relativeLuminance(a)
  const y = relativeLuminance(b)
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05)
}

function readable(surfaces: readonly Color[], choice: Color, ink: Color, minimum: number): Color {
  for (let step = 0; step <= 100; step++) {
    const candidate = mix(choice, ink, step / 100)
    if (surfaces.every((surface) => contrast(surface, candidate) >= minimum)) return candidate
  }
  return ink
}

function foreground(bg: Color): Color {
  return contrast(bg, white) >= contrast(bg, black) ? white : black
}

export function accentTextFor(accent: string): string {
  return colorHex(foreground(parseColor(accent) ?? black))
}

export function generatePalette(bgInput: string, accentInput: string): ThemeTokens['colors'] {
  const bg = parseColor(bgInput) ?? black
  const ink = foreground(bg)
  // Keep raised surfaces on the same side of the text as the background.
  const raised = ink === white ? white : black
  const surface = mix(bg, raised, 0.05)
  const elevated = mix(bg, raised, 0.09)
  const surfaceElevated = contrast(elevated, ink) >= 4.5 ? elevated : bg
  const card = contrast(surface, ink) >= 4.5 ? surface : bg
  const surfaces = [bg, card, surfaceElevated]
  const accent = readable(surfaces, parseColor(accentInput) ?? ink, ink, 4.5)
  const colors = {
    bg, surface: card, surfaceElevated,
    text: ink, mutedText: readable(surfaces, mix(surfaceElevated, ink, 0.65), ink, 4.5),
    accent, accentText: foreground(accent), border: readable(surfaces, mix(surfaceElevated, ink, 0.3), ink, 3),
  }
  return {
    bg: colorHex(colors.bg), surface: colorHex(colors.surface), surfaceElevated: colorHex(colors.surfaceElevated),
    text: colorHex(colors.text), mutedText: colorHex(colors.mutedText), accent: colorHex(colors.accent),
    accentText: colorHex(colors.accentText), border: colorHex(colors.border),
  }
}
