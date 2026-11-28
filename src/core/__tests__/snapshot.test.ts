import assert from 'node:assert/strict'
import { test } from 'node:test'
import { takeSnapshot } from '../../background/snapshotHandoff'
import { omitSnapshotAttribute, omitSnapshotElement } from '../snapshotPolicy'

test('snapshot policy removes active markup and private form metadata', () => {
  for (const tag of ['script', 'noscript', 'iframe', 'meta', 'foreignObject']) {
    assert.ok(omitSnapshotElement(tag, '', null, false), tag)
  }
  assert.ok(omitSnapshotElement('input', '', 'hidden', false))
  assert.ok(omitSnapshotElement('style', 'chameleon-theme-rules', null, false))
  assert.ok(omitSnapshotElement('div', '', null, true))
  assert.equal(omitSnapshotElement('img', 'logo', null, false), false)
  for (const name of ['onClick', 'onload', 'srcdoc', 'formaction', 'data-track-token', 'autoplay']) {
    assert.ok(omitSnapshotAttribute('div', name, 'value'), name)
  }
  assert.ok(omitSnapshotAttribute('input', 'value', 'password value'))
  assert.ok(omitSnapshotAttribute('a', 'href', 'https://example.com/private'))
  assert.equal(omitSnapshotAttribute('a', 'href', '#section'), false)
  assert.equal(omitSnapshotAttribute('img', 'src', 'https://example.com/logo.png'), false)
})

test('snapshot claims clear expired entries and consume fallback storage once', async () => {
  const session = new Map<string, unknown>()
  const local = new Map<string, unknown>()
  function area(entries: Map<string, unknown>) {
    return {
      async get(name: string) { return { [name]: entries.get(name) } },
      async remove(name: string) { entries.delete(name) },
    }
  }
  const cleared: string[] = []
  const previous = Object.getOwnPropertyDescriptor(globalThis, 'chrome')
  Object.defineProperty(globalThis, 'chrome', { configurable: true, value: {
    storage: { session: area(session), local: area(local) },
    alarms: { async clear(name: string) { cleared.push(name) } },
  } })
  try {
    const origin = 'https://studio.example.com'
    const snapshot = { hostname: 'example.com', html: '<html></html>' }
    const entry = { origin, token: 'token', snapshot, expiresAt: Date.now() + 10_000 }
    session.set('chameleon-snapshot-1', { ...entry, expiresAt: 0 })
    local.set('chameleon-snapshot-2', entry)
    assert.equal(await takeSnapshot(1, origin, 'token', snapshot.hostname), null)
    assert.equal(session.has('chameleon-snapshot-1'), false)
    assert.equal(await takeSnapshot(2, origin, 'other', snapshot.hostname), null)
    assert.equal(local.has('chameleon-snapshot-2'), true)
    const results = await Promise.all([
      takeSnapshot(2, origin, 'token', snapshot.hostname), takeSnapshot(2, origin, 'token', snapshot.hostname),
    ])
    assert.deepEqual(results, [snapshot, null])
    assert.equal(local.has('chameleon-snapshot-2'), false)
    assert.deepEqual(cleared, ['chameleon-snapshot-1', 'chameleon-snapshot-2'])
  } finally {
    if (previous) Object.defineProperty(globalThis, 'chrome', previous)
    else Reflect.deleteProperty(globalThis, 'chrome')
  }
})
