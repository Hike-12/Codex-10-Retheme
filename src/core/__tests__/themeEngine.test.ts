import assert from 'node:assert/strict'
import { test } from 'node:test'
import { buildFontFaceCss, preservesSiteFont } from '../fontRegistry'
import { defaultTheme } from '../presets'
import { buildPaintRule, buildThemeCss } from '../themeEngine'
import { readThemeProgress, themeScanPercent } from '../themeProgress'

test('reports scan progress from the initial page size and reserves completion for scan end', () => {
  assert.equal(themeScanPercent(0, 0), 0)
  assert.equal(themeScanPercent(30, 120), 25)
  assert.equal(themeScanPercent(121, 120), 99)
  assert.equal(readThemeProgress(null), null)
  assert.equal(readThemeProgress(99), 99)
  for (const value of [NaN, -1, 0.5, 100, '12']) assert.equal(readThemeProgress(value), undefined)
})

test('compiles full and early theme variables with local font URLs', () => {
  const resolveUrl = (path: string) => `/${path}`
  const css = buildThemeCss({ ...defaultTheme, surfaceOpacity: 0.4 }, resolveUrl)
  assert.match(css, /--ct-bg:#0a0a0c/)
  assert.match(css, /--ct-text:#f4f4f6/)
  assert.match(css, /--ct-surface-opacity:0\.4/)
  assert.match(css, /--ct-surface:rgba\(16,16,20,var\(--ct-surface-opacity\)\)/)
  assert.equal((buildFontFaceCss(resolveUrl).match(/@font-face/g) ?? []).length, 9)
  assert.match(css, /\/fonts\/space-grotesk-latin-400-normal\.woff2/)
  const early = buildThemeCss(defaultTheme, resolveUrl, true)
  assert.match(early, /--ct-bg:#0a0a0c/)
  assert.doesNotMatch(early, /--ct-surface-opacity/)
})

test('paint rules retain source alpha and declare important properties', () => {
  assert.match(buildPaintRule(2, { background: 'surface', backgroundAlpha: 0.4 }),
    /background-color:color-mix\(in srgb,var\(--ct-surface\) 40%,transparent\)!important/)
  assert.match(buildPaintRule(3, { text: 'text', font: 'heading' }), /font-family:var\(--ct-heading-font\)!important/)
  assert.doesNotMatch(buildPaintRule(4, { text: 'text' }), /font-family/)
  const options = buildPaintRule(5, { font: 'body', radius: true, shadow: true })
  for (const option of ['font', 'radius', 'shadow']) assert.ok(options.includes(`data-chameleon-options~="${option}"`))
})

test('preserves real icon and monospace fonts without matching similar body font names', () => {
  for (const family of ['"Material Symbols Rounded"', 'Material Icons', '"Font Awesome 6 Free"',
    'FontAwesome', 'Codicon', 'Octicons', 'Lucide', 'icomoon', 'Consolas, monospace', 'ui-monospace']) {
    assert.equal(preservesSiteFont(family), true, family)
  }
  for (const family of ['"Chameleon Space Grotesk", system-ui', 'Mono Grotesk Display', 'Iconic Sans']) {
    assert.equal(preservesSiteFont(family), false, family)
  }
})
