import assert from 'node:assert/strict'
import { test } from 'node:test'
import { pageTarget } from '../pageTarget'
import { defaultTheme } from '../presets'
import { decodeThemePack, encodeThemePack, readTheme } from '../themePack'

test('round-trips exports and supplies defaults for older packs', () => {
  assert.deepEqual(decodeThemePack(encodeThemePack([defaultTheme])), [defaultTheme])
  const legacy = Object.fromEntries(Object.entries(defaultTheme).filter(([key]) =>
    key !== 'wallpaper' && key !== 'surfaceOpacity' && key !== 'customCss'))
  const imported = decodeThemePack(JSON.stringify(legacy))[0]
  assert.equal(imported?.surfaceOpacity, 1)
  assert.equal(imported?.wallpaper.url, '')
})

test('rejects malformed and out-of-range theme data', () => {
  assert.throws(() => decodeThemePack('{bad'), SyntaxError)
  assert.throws(() => decodeThemePack('{"version":1,"themes":[]}'), /1–100/)
  assert.throws(() => decodeThemePack(' '.repeat(2_000_001)), /2 MB/)
  assert.equal(readTheme({ ...defaultTheme, surfaceOpacity: 0.1 }), null)
  assert.equal(readTheme({ ...defaultTheme, wallpaper: { ...defaultTheme.wallpaper, url: 'javascript:alert(1)' } }), null)
  assert.equal(readTheme({ ...defaultTheme, colors: { ...defaultTheme.colors, bg: 'rgb(1 2 3 4)' } }), null)
})

test('distinguishes browser system pages from ordinary websites', () => {
  for (const url of ['brave://settings/', 'chrome://settings/', 'about:blank',
    'https://chromewebstore.google.com/', 'https://chrome.google.com/webstore/detail/test']) {
    assert.deepEqual(pageTarget(url), { kind: 'system' })
  }
  assert.deepEqual(pageTarget('https://example.com/chromewebstore.google.com'), { kind: 'site', hostname: 'example.com' })
  assert.deepEqual(pageTarget(undefined), { kind: 'unavailable' })
})
