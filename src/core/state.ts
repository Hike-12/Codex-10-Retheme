import { parseColor } from './luminance'
import { createDefaultState, defaultTheme } from './presets'
import type { DomainRule, ExtensionState, PageStatus, ThemeTokens } from './types'
import { readWallpaperUrl } from './wallpaper'

export const maxCustomCss = 20_000

export function record(input: unknown): Record<string, unknown> {
  return input !== null && typeof input === 'object' && !Array.isArray(input)
    ? Object.fromEntries(Object.entries(input))
    : {}
}

function string(input: unknown, fallback: string): string {
  return typeof input === 'string' && input.trim() ? input.trim() : fallback
}

function flag(input: unknown, fallback: boolean): boolean {
  return typeof input === 'boolean' ? input : fallback
}

function range(input: unknown, fallback: number, min: number, max: number): number {
  return typeof input === 'number' && Number.isFinite(input)
    ? Math.min(max, Math.max(min, input))
    : fallback
}

export function normalizeTheme(input: unknown, id: string, base = defaultTheme): ThemeTokens {
  const value = record(input)
  const colors = record(value.colors)
  const type = record(value.typography)
  const geometry = record(value.geometry)
  const filters = record(value.filters)
  const wallpaper = record(value.wallpaper)
  const customCss = typeof value.customCss === 'string' && value.customCss.length <= maxCustomCss
    ? value.customCss : base.customCss
  function color(key: keyof ThemeTokens['colors']): string {
    const candidate = colors[key]
    return typeof candidate === 'string' && parseColor(candidate) ? candidate : base.colors[key]
  }
  const font = type.fontFamilyId
  const fontFamilyId = font === 'site' || font === 'space-grotesk' || font === 'editorial' ||
    font === 'plus-jakarta-sans' || font === 'bricolage-grotesque' || font === 'instrument-serif' ||
    font === 'jetbrains-mono' ? font : base.typography.fontFamilyId
  const radius = geometry.borderRadius
  const borderRadius = radius === null ? null : typeof radius === 'number' && Number.isFinite(radius)
    ? range(radius, 0, 0, 24)
    : base.geometry.borderRadius
  return {
    id,
    name: string(value.name, base.name),
    isBuiltIn: false,
    colors: {
      bg: color('bg'), surface: color('surface'), surfaceElevated: color('surfaceElevated'),
      text: color('text'), mutedText: color('mutedText'), accent: color('accent'),
      accentText: color('accentText'), border: color('border'),
    },
    typography: {
      fontFamilyId,
      fontScale: range(type.fontScale, base.typography.fontScale, 0.85, 1.25),
      lineHeight: range(type.lineHeight, base.typography.lineHeight, 1.2, 2),
      letterSpacing: range(type.letterSpacing, base.typography.letterSpacing, -0.03, 0.08),
    },
    geometry: {
      borderRadius,
      stripShadows: flag(geometry.stripShadows, base.geometry.stripShadows),
      customScrollbar: flag(geometry.customScrollbar, base.geometry.customScrollbar),
    },
    filters: {
      contrast: range(filters.contrast, base.filters.contrast, 80, 130),
      brightness: range(filters.brightness, base.filters.brightness, 80, 120),
      saturation: range(filters.saturation, base.filters.saturation, 0, 150),
    },
    wallpaper: {
      url: readWallpaperUrl(wallpaper.url) ?? base.wallpaper.url,
      size: wallpaper.size === 'cover' || wallpaper.size === 'contain' || wallpaper.size === 'repeat'
        ? wallpaper.size : base.wallpaper.size,
      position: wallpaper.position === 'center' || wallpaper.position === 'top'
        ? wallpaper.position : base.wallpaper.position,
      blurPx: range(wallpaper.blurPx, base.wallpaper.blurPx, 0, 12),
      veilColor: typeof wallpaper.veilColor === 'string' && parseColor(wallpaper.veilColor)
        ? wallpaper.veilColor : base.wallpaper.veilColor,
      veilOpacity: range(wallpaper.veilOpacity, base.wallpaper.veilOpacity, 0, 0.92),
    },
    surfaceOpacity: range(value.surfaceOpacity, base.surfaceOpacity, 0.2, 1),
    ...(customCss !== undefined && { customCss }),
  }
}

export function themeById(state: ExtensionState, id: string): ThemeTokens | undefined {
  return Object.hasOwn(state.themes, id) ? state.themes[id] : undefined
}

export function ruleForHost(state: ExtensionState, hostname: string): DomainRule | undefined {
  const key = hostname.toLowerCase()
  return Object.hasOwn(state.domainRules, key) ? state.domainRules[key] : undefined
}

export function normalizeState(input: unknown): ExtensionState {
  const value = record(input)
  const state = createDefaultState()
  state.globalEnabled = flag(value.globalEnabled, true)
  for (const [id, theme] of Object.entries(record(value.themes))) {
    if (!themeById(state, id) && id.trim()) {
      Object.defineProperty(state.themes, id, {
        value: normalizeTheme(theme, id), enumerable: true, writable: true, configurable: true,
      })
    }
  }
  if (typeof value.defaultThemeId === 'string' && themeById(state, value.defaultThemeId)) {
    state.defaultThemeId = value.defaultThemeId
  }
  state.domainRules = Object.fromEntries(Object.entries(record(value.domainRules)).flatMap(([key, input]) => {
    if (!key.trim()) return []
    const value = record(input)
    const hostname = key.toLowerCase()
    const themeId = string(value.themeId, state.defaultThemeId)
    const theme = themeById(state, themeId) ?? themeById(state, state.defaultThemeId) ?? defaultTheme
    const rule: DomainRule = {
      hostname, themeId, enabled: flag(value.enabled, true),
      hiddenSelectors: Array.isArray(value.hiddenSelectors)
        ? value.hiddenSelectors.filter((item): item is string => typeof item === 'string' && Boolean(item.trim()))
        : [],
      updatedAt: range(value.updatedAt, 0, 0, Number.MAX_SAFE_INTEGER),
    }
    if (value.overrides !== undefined) {
      const raw = record(value.overrides)
      const overrides = normalizeTheme(raw, theme.id, theme)
      rule.overrides = {
        ...(Object.hasOwn(raw, 'name') && { name: overrides.name }),
        ...(Object.hasOwn(raw, 'colors') && { colors: overrides.colors }),
        ...(Object.hasOwn(raw, 'typography') && { typography: overrides.typography }),
        ...(Object.hasOwn(raw, 'geometry') && { geometry: overrides.geometry }),
        ...(Object.hasOwn(raw, 'filters') && { filters: overrides.filters }),
        ...(Object.hasOwn(raw, 'wallpaper') && { wallpaper: overrides.wallpaper }),
        ...(Object.hasOwn(raw, 'surfaceOpacity') && { surfaceOpacity: overrides.surfaceOpacity }),
        ...(Object.hasOwn(raw, 'customCss') && overrides.customCss !== undefined && { customCss: overrides.customCss }),
      }
    }
    return [[hostname, rule]]
  }))
  return state
}

export function resolveSiteTheme(state: ExtensionState, hostname: string): ThemeTokens | null {
  const rule = ruleForHost(state, hostname)
  if (!state.globalEnabled || rule?.enabled === false) return null
  const theme = themeById(state, rule?.themeId ?? state.defaultThemeId) ??
    themeById(state, state.defaultThemeId) ?? defaultTheme
  return rule?.overrides
    ? { ...normalizeTheme(rule.overrides, theme.id, theme), isBuiltIn: theme.isBuiltIn }
    : theme
}

export function pageStatus(theme: ThemeTokens | null): PageStatus {
  return theme ? { active: true, themeId: theme.id, name: theme.name, accent: theme.colors.accent }
    : { active: false }
}
