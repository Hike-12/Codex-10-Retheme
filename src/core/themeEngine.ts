import { buildFontFaceCss, fontStack } from './fontRegistry'
import { parseColor, relativeLuminance } from './luminance'
import type { ColorRole } from './luminance'
import { defaultWallpaper } from './presets'
import type { ThemeTokens } from './types'
import { readWallpaperUrl } from './wallpaper'
import { readableWallpaperTint } from './wallpaperContrast'

export const paintAttribute = 'data-chameleon-paint'
export const paintOptionsAttribute = 'data-chameleon-options'

export interface PaintRule {
  background?: ColorRole
  backgroundAlpha?: number
  layeredSurface?: true
  text?: ColorRole | 'accent-text'
  borders?: string
  font?: 'body' | 'heading'
  fontSize?: number
  radius?: true
  shadow?: true
  hidden?: true
}

const colorProperties = {
  bg: 'bg', surface: 'surface', surfaceElevated: 'surface-elevated', text: 'text',
  mutedText: 'muted', accent: 'accent', accentText: 'accent-text', border: 'border',
} satisfies Record<keyof ThemeTokens['colors'], string>

const colorKeys = [
  'bg', 'surface', 'surfaceElevated', 'text', 'mutedText', 'accent', 'accentText', 'border',
] as const satisfies readonly (keyof ThemeTokens['colors'])[]

function adjustColor(value: string, filters: ThemeTokens['filters']): string {
  const { brightness, contrast, saturation } = filters
  const color = parseColor(value)
  if (!color) return 'transparent'
  if (brightness === 100 && contrast === 100 && saturation === 100) return value
  const gray = 0.213 * color.r + 0.715 * color.g + 0.072 * color.b
  const channels = [color.r, color.g, color.b].map((value) => {
    const saturated = gray + (value - gray) * saturation / 100
    const contrasted = (saturated * brightness / 100 - 127.5) * contrast / 100 + 127.5
    return Math.round(Math.min(255, Math.max(0, contrasted)))
  })
  return `rgb(${channels.join(' ')} / ${color.a})`
}

function paletteValue(key: keyof ThemeTokens['colors'], theme: ThemeTokens, alpha = 'var(--ct-surface-opacity)'): string {
  const color = adjustColor(theme.colors[key], theme.filters)
  if (key !== 'surface' && key !== 'surfaceElevated') return color
  const channels = parseColor(color)
  if (!channels) return color
  const { r, g, b, a } = channels
  const opacity = a === 1 ? alpha : `calc(${alpha} * ${a})`
  return `rgba(${r},${g},${b},${opacity})`
}

export function buildThemeCss(theme: ThemeTokens, resolveUrl: (path: string) => string, early = false): string {
  const { colors, filters, geometry, typography } = theme
  const wallpaper = theme.wallpaper ?? defaultWallpaper
  const wallpaperUrl = readWallpaperUrl(wallpaper.url) ?? ''
  const opacity = theme.surfaceOpacity ?? 1
  const palette = colorKeys
    .filter((key) => !early || key === 'bg' || key === 'text')
    .map((key) => `--ct-${colorProperties[key]}:${paletteValue(key, theme)};`)
    .join('')
  const bg = parseColor(adjustColor(colors.bg, filters))
  const scheme = bg && relativeLuminance(bg) < 0.25 ? 'dark' : 'light'
  const type = early ? '' : [
    `--ct-surface-opacity:${opacity};`,
    `--ct-layered-surface-opacity:${wallpaperUrl ? Number((opacity ** 3).toFixed(4)) : opacity};`,
    `--ct-layered-surface:${paletteValue('surface', theme, 'var(--ct-layered-surface-opacity)')};`,
    `--ct-layered-surface-elevated:${paletteValue('surfaceElevated', theme, 'var(--ct-layered-surface-opacity)')};`,
    `--ct-page-paint:${wallpaperUrl ? 'transparent' : 'var(--ct-bg)'};`,
    `--ct-font:${fontStack(typography.fontFamilyId)};`,
    `--ct-heading-font:${fontStack(typography.fontFamilyId === 'editorial' ? 'instrument-serif' : typography.fontFamilyId)};`,
    `--ct-radius:${geometry.borderRadius ?? 0}px;`,
    `--ct-font-scale:${typography.fontScale};`,
    `--ct-line-height:${typography.lineHeight};`,
    `--ct-letter-spacing:${typography.letterSpacing}em;`,
  ].join('')
  const root = `:root{${palette}${type}background-color:var(--ct-bg)!important;color:var(--ct-text)!important;color-scheme:${scheme};}`
  const scrollbars = !early && geometry.customScrollbar
    ? ':root{scrollbar-color:var(--ct-border) var(--ct-bg);}' : ''
  return [buildFontFaceCss(resolveUrl), root, scrollbars,
    !early && wallpaperUrl ? buildWallpaperCss({ ...wallpaper, url: wallpaperUrl }, theme) : ''].join('\n')
}

function buildWallpaperCss(wallpaper: ThemeTokens['wallpaper'], theme: ThemeTokens): string {
  const { url, size, position, blurPx, veilColor, veilOpacity } = wallpaper
  const tint = parseColor(veilColor)
  if (!url || !tint) return ''
  const { r, g, b, a } = readableWallpaperTint(tint, veilOpacity,
    parseColor(adjustColor(theme.colors.text, theme.filters)), parseColor(adjustColor(theme.colors.mutedText, theme.filters)))
  const image = '"' + url.replace(/["\\]/g, '\\$&') + '"'
  return [
    ':root{isolation:isolate;}',
    ':is(#chameleon-theme-vars#chameleon-theme-vars#chameleon-theme-vars,html)>body:is(#chameleon-theme-rules,body){background-color:transparent!important;background-image:none!important;}',
    ':root::before{content:""!important;position:fixed!important;z-index:-1!important;pointer-events:none!important;',
    `inset:${-blurPx * 2}px!important;filter:blur(${blurPx}px)!important;`,
    `background:var(--ct-bg) url(${image}) ${position} / ${size === 'repeat' ? 'auto' : size} ${size === 'repeat' ? 'repeat' : 'no-repeat'}!important;`,
    `box-shadow:inset 0 0 0 100vmax rgba(${r},${g},${b},${a * veilOpacity})!important;}`,
  ].join('')
}

export function buildPaintRule(id: number, paint: PaintRule): string {
  const declarations: string[] = []
  function add(property: string, value: string) {
    declarations.push(`${property}:${value}!important;`)
  }
  if (paint.background) {
    const color = paint.background === 'bg' ? 'var(--ct-page-paint)' :
      `var(--ct-${paint.layeredSurface ? 'layered-' : ''}${paint.background})`
    const value = paint.backgroundAlpha === undefined ? color :
      `color-mix(in srgb,${color} ${paint.backgroundAlpha * 100}%,transparent)`
    add('background-color', value)
  }
  if (paint.text) add('color', `var(--ct-${paint.text})`)
  for (const side of paint.borders?.split(' ') ?? []) add(`border-${side}-color`, 'var(--ct-border)')
  if (paint.fontSize !== undefined) {
    add('font-size', `calc(${paint.fontSize}px * var(--ct-font-scale))`)
    add('line-height', 'var(--ct-line-height)')
    add('letter-spacing', 'var(--ct-letter-spacing)')
  }
  if (paint.hidden) add('display', 'none')
  // Match the paint marker while reserving priority over compound site ID selectors.
  const selector = `[${paintAttribute}="${id}"]`
  const target = `:is(#chameleon-theme-rules#chameleon-theme-rules#chameleon-theme-rules,${selector})${selector}`
  const rule = declarations.length ? `${target}{${declarations.join('')}}` : ''
  function optional(option: string, declaration: string): string {
    return `:where(:root[${paintOptionsAttribute}~="${option}"]) ${target}{${declaration}!important;}`
  }
  return rule
    + (paint.font ? optional('font', `font-family:var(--ct-${paint.font === 'heading' ? 'heading-' : ''}font)`) : '')
    + (paint.radius ? optional('radius', 'border-radius:var(--ct-radius)') : '')
    + (paint.shadow ? optional('shadow', 'box-shadow:none') : '')
}
