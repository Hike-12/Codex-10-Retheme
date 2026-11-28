export type FontFamilyId =
  | 'site'
  | 'space-grotesk'
  | 'editorial'
  | 'plus-jakarta-sans'
  | 'bricolage-grotesque'
  | 'instrument-serif'
  | 'jetbrains-mono'

export interface ThemeTokens {
  id: string
  name: string
  isBuiltIn: boolean
  colors: {
    bg: string
    surface: string
    surfaceElevated: string
    text: string
    mutedText: string
    accent: string
    accentText: string
    border: string
  }
  typography: {
    fontFamilyId: FontFamilyId
    fontScale: number
    lineHeight: number
    letterSpacing: number
  }
  geometry: {
    borderRadius: number | null
    stripShadows: boolean
    customScrollbar: boolean
  }
  filters: {
    contrast: number
    brightness: number
    saturation: number
  }
}

export interface DomainRule {
  hostname: string
  enabled: boolean
  themeId: string
  overrides?: Partial<ThemeTokens>
  hiddenSelectors: string[]
  updatedAt: number
}

export interface ExtensionState {
  globalEnabled: boolean
  defaultThemeId: string
  themes: Record<string, ThemeTokens>
  domainRules: Record<string, DomainRule>
}

export type PageStatus =
  | { active: false }
  | { active: true; themeId: string; name: string; accent: string }
