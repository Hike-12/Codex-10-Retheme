import assert from 'node:assert/strict'
import { test } from 'node:test'
import { classifyColor, parseColor, relativeLuminance } from '../luminance'
import { accentTextFor, generatePalette } from '../palette'

function color(value: string) {
  const result = parseColor(value)
  assert.ok(result, value)
  return result
}

test('parses supported colors and rejects ambiguous RGB', () => {
  assert.deepEqual(color('#0f08'), { r: 0, g: 255, b: 0, a: 136 / 255 })
  assert.deepEqual(color('rgb(100% 0% 50% / 25%)'), { r: 255, g: 0, b: 127.5, a: 0.25 })
  assert.deepEqual(color('rgba(0, 0, 0, 0)'), color('transparent'))
  for (const input of ['rgb(2 4 6 1)', 'rgb(2,4,6 / 1)', 'rgb(2 4 6 /)', 'rgb(2 4 6 / 0.5 / 1)']) {
    assert.equal(parseColor(input), null, input)
  }
})

test('classifies paint using linear luminance and role', () => {
  assert.equal(relativeLuminance(color('#fff')), 1)
  assert.equal(relativeLuminance(color('#000')), 0)
  assert.equal(relativeLuminance(color('#f00')), 0.2126)
  assert.equal(classifyColor(color('#fff'), 'background'), 'bg')
  assert.equal(classifyColor(color('#e4e8ee'), 'background'), 'surface')
  assert.equal(classifyColor(color('#808080'), 'background'), 'surface-elevated')
  assert.equal(classifyColor(color('#808080'), 'text'), 'muted')
  assert.equal(classifyColor(color('#38bdf8'), 'text'), 'accent')
  assert.equal(classifyColor(color('#38bdf8'), 'border'), 'border')
})

function ratio(a: string, b: string): number {
  const x = relativeLuminance(color(a))
  const y = relativeLuminance(color(b))
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05)
}

test('keeps text, accent and border legible on all three generated surfaces', () => {
  for (const bg of ['#000', '#333', '#737373', '#777', '#818181', '#efe8cd', '#fff']) {
    for (const input of ['#000', '#fff', '#8a31d4', '#cf5a2c', '#0af']) {
      const colors = generatePalette(bg, input)
      for (const surface of [colors.bg, colors.surface, colors.surfaceElevated]) {
        for (const text of [colors.text, colors.mutedText, colors.accent]) {
          assert.ok(ratio(surface, text) >= 4.5, `${surface} / ${text}`)
        }
        assert.ok(ratio(surface, colors.border) >= 3)
      }
      assert.ok(ratio(colors.accent, colors.accentText) >= 4.5)
      assert.ok(ratio(input, accentTextFor(input)) >= 4.5)
    }
  }
})
