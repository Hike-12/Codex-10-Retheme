export interface Color {
  r: number
  g: number
  b: number
  a: number
}

type Paint = 'background' | 'text' | 'border'
export type ColorRole = 'bg' | 'surface' | 'surface-elevated' | 'text' | 'muted' | 'accent' | 'border'

function parseChannel(value: string, max: number): number | null {
  if (!/^[+-]?(?:\d*\.\d+|\d+\.?\d*)(?:e[+-]?\d+)?%?$/i.test(value)) return null
  const numeric = Number(value.replace(/%$/, ''))
  if (!Number.isFinite(numeric)) return null
  return Math.min(max, Math.max(0, value.endsWith('%') ? numeric * max / 100 : numeric))
}

export function parseColor(input: string): Color | null {
  const value = input.trim().toLowerCase()
  if (value === 'transparent') return { r: 0, g: 0, b: 0, a: 0 }
  if (/^#(?:[\da-f]{3}|[\da-f]{4}|[\da-f]{6}|[\da-f]{8})$/.test(value)) {
    const hex = value.slice(1)
    const full = hex.length <= 4 ? [...hex].map((digit) => digit.repeat(2)).join('') : hex
    return {
      r: parseInt(full.slice(0, 2), 16),
      g: parseInt(full.slice(2, 4), 16),
      b: parseInt(full.slice(4, 6), 16),
      a: full.length === 8 ? parseInt(full.slice(6, 8), 16) / 255 : 1,
    }
  }

  const match = /^rgba?\(([^()]+)\)$/.exec(value)?.[1]
  if (!match) return null
  const [channels, opacity, ...extra] = match.split('/')
  if (!channels || extra.length || (opacity !== undefined && !opacity.trim())) return null
  const legacy = channels.includes(',')
  const parts = legacy ? channels.split(',').map((part) => part.trim()) : channels.trim().split(/\s+/)
  if (legacy && opacity !== undefined) return null
  if (parts.length !== 3 && !(legacy && parts.length === 4)) return null
  const [red, green, blue, alpha = opacity?.trim() ?? '1'] = parts
  if (!red || !green || !blue) return null
  const r = parseChannel(red, 255)
  const g = parseChannel(green, 255)
  const b = parseChannel(blue, 255)
  const a = parseChannel(alpha, 1)
  return r === null || g === null || b === null || a === null ? null : { r, g, b, a }
}

export function relativeLuminance({ r, g, b }: Color): number {
  function linear(channel: number): number {
    const srgb = channel / 255
    return srgb <= 0.04045 ? srgb / 12.92 : ((srgb + 0.055) / 1.055) ** 2.4
  }
  return 0.2126 * linear(r) + 0.7152 * linear(g) + 0.0722 * linear(b)
}

export function classifyColor(color: Color, paint: Paint): ColorRole {
  if (paint === 'border') return 'border'

  const luminance = relativeLuminance(color)
  const chroma = Math.max(color.r, color.g, color.b) - Math.min(color.r, color.g, color.b)
  if (chroma >= 65 && luminance >= 0.08 && luminance < 0.85) return 'accent'
  if (paint === 'text') {
    return color.a < 0.75 || (luminance >= 0.18 && luminance <= 0.65) ? 'muted' : 'text'
  }
  if (luminance > 0.82 || luminance < 0.08) return 'bg'
  if (luminance >= 0.65 || luminance <= 0.18) return 'surface'
  return 'surface-elevated'
}
