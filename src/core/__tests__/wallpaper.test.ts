import assert from 'node:assert/strict'
import { test } from 'node:test'
import { parseColor, relativeLuminance } from '../luminance'
import { defaultTheme, defaultWallpaper } from '../presets'
import { normalizeState, resolveSiteTheme } from '../state'
import { buildPaintRule, buildThemeCss } from '../themeEngine'
import { readTheme } from '../themePack'
import type { ThemeTokens } from '../types'
import { maxWallpaperUrl, readWallpaperUrl } from '../wallpaper'
import { readableWallpaperTint } from '../wallpaperContrast'

const themeCss = (theme: ThemeTokens) => buildThemeCss(theme, (path) => '/' + path)

test('builds all wallpaper sizing modes and RGBA values for nested surfaces', () => {
  for (const size of ['cover', 'contain', 'repeat'] as const) {
    const wallpaper = { ...defaultWallpaper, url: 'https://example.com/photo.jpg', size, blurPx: 4 }
    const css = themeCss({ ...defaultTheme, wallpaper, surfaceOpacity: 0.65 })
    assert.match(css, /:root::before\{.*filter:blur\(4px\)/)
    assert.ok(css.includes(size === 'repeat' ? 'center / auto repeat' : 'center / ' + size + ' no-repeat'))
    assert.match(css, /--ct-surface:rgba\(16,16,20,var\(--ct-surface-opacity\)\)/)
    assert.match(css, /--ct-surface-opacity:0\.65;/)
    assert.match(css, /--ct-layered-surface-opacity:0\.2746;/)
  }
  assert.match(buildPaintRule(1, { background: 'surface', layeredSurface: true }), /--ct-layered-surface\)/)
  const cleared = themeCss(defaultTheme)
  assert.doesNotMatch(cleared, /:root::before/)
  assert.match(cleared, /--ct-surface-opacity:1;/)
  assert.equal(readWallpaperUrl('data:image/jpeg;base64,' + 'a'.repeat(maxWallpaperUrl)), undefined)
})

test('strong veils protect light and dark ink across bright and dark photo pixels', () => {
  for (const [foreground, requested] of [['#f4f4f6', '#ffffff'], ['#18181b', '#000000']] as const) {
    const ink = parseColor(foreground)
    const tint = parseColor(requested)
    assert.ok(ink && tint)
    const result = readableWallpaperTint(tint, 0.85, ink, ink)
    assert.notDeepEqual(result, tint)
    assert.deepEqual(readableWallpaperTint(tint, 0.2, ink, ink), tint)
    const inkLight = relativeLuminance(ink)
    for (const pixel of [0, 255]) {
      const mixed = (channel: number) => pixel * 0.15 + channel * 0.85
      const backdrop = relativeLuminance({ r: mixed(result.r), g: mixed(result.g), b: mixed(result.b), a: 1 })
      assert.ok((Math.max(inkLight, backdrop) + 0.05) / (Math.min(inkLight, backdrop) + 0.05) >= 4.5)
    }
  }
})

test('legacy themes and overrides receive safe wallpaper, opacity, and CSS defaults', () => {
  const { wallpaper, surfaceOpacity, customCss, ...legacy } = defaultTheme
  assert.ok(wallpaper)
  assert.equal(surfaceOpacity, 1)
  assert.equal(customCss, undefined)
  const theme = readTheme({ ...legacy, id: 'legacy', isBuiltIn: false })
  assert.ok(theme)
  const state = normalizeState({ themes: { legacy: { ...legacy, id: 'legacy' } }, domainRules: {
    'example.com': { themeId: 'legacy', enabled: true, overrides: { colors: { bg: '#123456' } } },
  } })
  const saved = resolveSiteTheme(state, 'example.com')
  assert.ok(saved)
  assert.deepEqual(saved.wallpaper, defaultWallpaper)
  assert.equal(saved.surfaceOpacity, 1)
  assert.equal(saved.customCss ?? '', '')
  assert.match(themeCss(saved), /--ct-bg:#123456;/)
})
