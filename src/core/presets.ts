import type { ExtensionState, ThemeTokens, WallpaperTokens } from './types'

export const defaultWallpaper: Readonly<WallpaperTokens> = {
  url: '', size: 'cover', position: 'center', blurPx: 0, veilColor: '#000000', veilOpacity: 0.36,
}

function preset(
  id: string,
  name: string,
  colors: ThemeTokens['colors'],
  fontFamilyId: ThemeTokens['typography']['fontFamilyId'],
  borderRadius: number | null = null,
): ThemeTokens {
  return {
    id, name, isBuiltIn: true, colors,
    typography: { fontFamilyId, fontScale: 1, lineHeight: 1.5, letterSpacing: 0 },
    geometry: { borderRadius, stripShadows: false, customScrollbar: true },
    filters: { contrast: 100, brightness: 100, saturation: 100 },
    wallpaper: { ...defaultWallpaper },
    surfaceOpacity: 1,
  }
}

export const defaultTheme = preset('obsidian-studio', 'Obsidian Studio', {
  bg: '#0a0a0c', surface: '#101014', surfaceElevated: '#141418', text: '#f4f4f6',
  mutedText: '#a1a1ad', accent: '#c4b5fd', accentText: '#171027', border: '#393940',
}, 'space-grotesk')

export const builtInThemes = [
  defaultTheme,
  preset('warm-editorial-paper', 'Warm Editorial Paper', {
    bg: '#f7f3eb', surface: '#fffaf2', surfaceElevated: '#efe9dc', text: '#1c1917',
    mutedText: '#64584b', accent: '#c2410c', accentText: '#ffffff', border: '#cfc3b0',
  }, 'editorial'),
  preset('nordic-slate', 'Nordic Slate', {
    bg: '#0f172a', surface: '#192439', surfaceElevated: '#1e293b', text: '#e2e8f0',
    mutedText: '#a4b5ce', accent: '#38bdf8', accentText: '#08243a', border: '#465974',
  }, 'plus-jakarta-sans'),
  preset('terminal-phosphor', 'Terminal Phosphor', {
    bg: '#090d0a', surface: '#101812', surfaceElevated: '#19251d', text: '#d1fae5',
    mutedText: '#8eba9f', accent: '#10b981', accentText: '#041b12', border: '#345444',
  }, 'jetbrains-mono'),
  preset('high-contrast-ink', 'High-Contrast Ink', {
    bg: '#000000', surface: '#111111', surfaceElevated: '#1b1b1b', text: '#ffffff',
    mutedText: '#d4d4d4', accent: '#facc15', accentText: '#161000', border: '#777777',
  }, 'site', 0),
  preset('soft-daylight', 'Soft Daylight', {
    bg: '#fafafa', surface: '#ffffff', surfaceElevated: '#f0f0f5', text: '#18181b',
    mutedText: '#54545e', accent: '#4f46e5', accentText: '#ffffff', border: '#d4d4df',
  }, 'bricolage-grotesque'),
]

export function createDefaultState(): ExtensionState {
  return {
    globalEnabled: true,
    defaultThemeId: defaultTheme.id,
    themes: Object.fromEntries(builtInThemes.map((theme) => [theme.id, theme])),
    domainRules: {},
  }
}
