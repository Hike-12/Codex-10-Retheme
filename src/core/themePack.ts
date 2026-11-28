import { parseColor } from './luminance'
import { normalizeTheme, record } from './state'
import type { ThemeTokens } from './types'

export function readTheme(value: unknown): ThemeTokens | null {
  const theme = record(value)
  const { id, name, isBuiltIn } = theme
  if (typeof id !== 'string' || !id.trim() || id.length > 120 ||
      typeof name !== 'string' || !name.trim() || name.length > 80 ||
      typeof isBuiltIn !== 'boolean') return null
  const colors = record(theme.colors)
  for (const key of ['bg', 'surface', 'surfaceElevated', 'text', 'mutedText', 'accent', 'accentText', 'border']) {
    const color = colors[key]
    if (typeof color !== 'string' || color.length > 64 || !parseColor(color)) return null
  }
  const type = record(theme.typography)
  const geometry = record(theme.geometry)
  const filters = record(theme.filters)
  const normalized = normalizeTheme(theme, id)
  if (type.fontFamilyId !== normalized.typography.fontFamilyId ||
      type.fontScale !== normalized.typography.fontScale ||
      type.lineHeight !== normalized.typography.lineHeight ||
      type.letterSpacing !== normalized.typography.letterSpacing ||
      geometry.borderRadius !== normalized.geometry.borderRadius ||
      geometry.stripShadows !== normalized.geometry.stripShadows ||
      geometry.customScrollbar !== normalized.geometry.customScrollbar ||
      filters.contrast !== normalized.filters.contrast ||
      filters.brightness !== normalized.filters.brightness ||
      filters.saturation !== normalized.filters.saturation) return null
  return { ...normalized, isBuiltIn }
}

export function encodeThemePack(themes: readonly ThemeTokens[]): string {
  return JSON.stringify({ version: 1, themes })
}

export function decodeThemePack(text: string): ThemeTokens[] {
  if (text.length > 200_000) throw new Error('Theme JSON exceeds the 200 KB limit.')
  const raw: unknown = JSON.parse(text)
  const envelope = record(raw)
  const themes: unknown = envelope.version === 1 ? envelope.themes : [raw]
  if (!Array.isArray(themes) || !themes.length || themes.length > 100) {
    throw new Error('Expected a single theme or a version 1 pack with 1–100 themes.')
  }
  return themes.map((value: unknown) => {
    const theme = readTheme(value)
    if (!theme) throw new Error('Invalid theme. Check colors, font, and slider ranges.')
    return theme
  })
}
