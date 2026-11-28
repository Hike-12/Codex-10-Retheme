import assert from 'node:assert/strict'
import { test } from 'node:test'
import { packPaintSamples, paintCacheScope, paintSamples, readPaintCache } from '../../platform/paintCache'
import type { PaintSample } from '../../platform/paintCache'

test('round-trips generated paint without duplicating rules or mixing pages', () => {
  const location = { origin: 'https://example.com', pathname: '/chat', search: '?thread=example' }
  const page = paintCacheScope(location)
  assert.notEqual(page, paintCacheScope({ ...location, search: '?thread=other' }))
  const samples = new Map<number, PaintSample>([
    [100, { paint: { background: 'surface', text: 'text' }, context: 2 }],
    [101, { paint: { background: 'surface', text: 'text' }, context: 2 }],
    [102, { paint: {}, context: 0 }],
  ])
  const packed = packPaintSamples(200, samples)
  assert.equal(packed.rules.length, 1)
  const stored = { version: 2, page, expires: 1000, ...packed }
  const restored = readPaintCache(stored, page, 1)
  assert.ok(restored)
  assert.deepEqual(paintSamples(restored), samples)
  assert.equal(readPaintCache(stored, page + 1, 1), undefined)
  assert.equal(readPaintCache(stored, page, 1000), undefined)
  assert.equal(readPaintCache({ ...stored, version: 1 }, page, 1), undefined)
  assert.equal(readPaintCache({ ...stored, nodes: [[100, 2, 0]] }, page, 1), undefined)
  assert.equal(readPaintCache({ ...stored, rules: [{ borders: 'top;color:red' }] }, page, 1), undefined)
})
