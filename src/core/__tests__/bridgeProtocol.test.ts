import assert from 'node:assert/strict'
import { test } from 'node:test'
import { resolveSnapshotCss } from '../../content/snapshotStyles'
import { readBridgeRequest, readExtensionEnvelope, readStudioEnvelope, readTabSnapshot, studioBridge } from '../bridgeProtocol'
import { createDefaultState, defaultTheme } from '../presets'
import { maxSnapshotBytes } from '../snapshot'
import { createThemeStorage } from '../storage'
import { defaultStudioOrigin, isTrustedStudioOrigin, readStudioOrigin } from '../studioOrigin'

const id = '95d47ff5-cd12-42ab-afb2-c907aefcb4f0'

test('accepts only routed messages and validates custom theme mutations', () => {
  const envelope = { namespace: studioBridge, direction: 'studio', id, payload: { type: 'STUDIO_PING' } }
  assert.deepEqual(readStudioEnvelope(envelope), { id, request: { type: 'STUDIO_PING' } })
  assert.equal(readStudioEnvelope({ ...envelope, direction: 'extension' }), null)
  assert.equal(readStudioEnvelope({ ...envelope, id: 'invalid' }), null)
  assert.equal(readStudioEnvelope({ ...envelope, source: 'extension' }), null)
  assert.equal(readBridgeRequest({ type: 'STUDIO_PING', action: { type: 'global', enabled: false } }), null)
  assert.equal(readBridgeRequest({ type: 'SYNC_THEME_UPSERT', theme: defaultTheme }), null)
  const custom = { ...defaultTheme, id, isBuiltIn: false }
  assert.deepEqual(readBridgeRequest({ type: 'SYNC_THEME_UPSERT', theme: custom }), { type: 'SYNC_THEME_UPSERT', theme: custom })
  assert.equal(readExtensionEnvelope({ namespace: studioBridge, direction: 'extension', id,
    payload: { type: 'EXTENSION_PONG', version: '0.1.0', state: createDefaultState() } })?.reply.type, 'EXTENSION_PONG')
})

test('validates partial overrides and rejects dangling preset references', async () => {
  const input = { type: 'SYNC_DOMAIN_RULE', rule: {
    hostname: 'example.com', themeId: defaultTheme.id, enabled: true, hiddenSelectors: ['#ads'],
    overrides: { colors: { bg: '#ff0000' }, surfaceOpacity: 0.4 },
  } }
  const valid = readBridgeRequest(input)
  assert.equal(valid?.type, 'SYNC_DOMAIN_RULE')
  assert.equal(readBridgeRequest({ ...input, rule: { ...input.rule, hostname: 'example.com/path' } }), null)
  assert.equal(readBridgeRequest({ ...input, rule: { ...input.rule, overrides: { surfaceOpacity: 0.01 } } }), null)
  assert.equal(readBridgeRequest({ ...input, rule: { ...input.rule, hiddenSelectors: [123] } }), null)
  let saved: unknown
  const storage = createThemeStorage({
    async read() { return saved },
    async write(state) { saved = state },
    subscribe() { return () => {} },
  })
  if (valid?.type !== 'SYNC_DOMAIN_RULE') assert.fail('Expected a domain rule.')
  await storage.setDomainRule(valid.rule)
  assert.equal((await storage.getState()).domainRules['example.com']?.overrides?.colors?.bg, '#ff0000')
  await assert.rejects(storage.setDomainRule({ ...valid.rule, themeId: 'missing' }), /unavailable theme/)
})

test('limits Studio access to exact trusted origins and snapshot handoff tokens', () => {
  assert.ok(isTrustedStudioOrigin(defaultStudioOrigin, undefined))
  assert.ok(isTrustedStudioOrigin('http://127.0.0.1:5173', undefined))
  assert.equal(isTrustedStudioOrigin('https://unrelated.vercel.app', undefined), false)
  assert.equal(isTrustedStudioOrigin('https://studio.example.com:444', 'https://studio.example.com'), false)
  assert.equal(isTrustedStudioOrigin('https://studio.example.com:444', 'https://studio.example.com:444/'), true)
  assert.equal(readStudioOrigin('https://example.com/subpath'), undefined)
  assert.equal(readStudioOrigin('http://example.com'), undefined)
  assert.equal(readBridgeRequest({ type: 'REQUEST_PENDING_SNAPSHOT', hostname: 'example.com', token: 'bad' }), null)
  assert.equal(readBridgeRequest({ type: 'REQUEST_PENDING_SNAPSHOT', hostname: 'example.com', token: id })?.type,
    'REQUEST_PENDING_SNAPSHOT')
})

test('counts snapshot bytes and resolves captured stylesheet assets', () => {
  assert.ok(readTabSnapshot({ hostname: 'example.com', html: '<html><body>Preview</body></html>' }))
  assert.equal(readTabSnapshot({ hostname: 'example.com', html: 'é'.repeat(maxSnapshotBytes / 2 + 1) }), null)
  const css = resolveSnapshotCss('background:url("../tiles.svg");mask:url(#icon);cursor:url(blob:https://example.com/t),auto',
    'https://example.com/assets/css/site.css')
  assert.equal(css, 'background:url("https://example.com/assets/tiles.svg");mask:url("#icon");cursor:url("about:blank"),auto')
})
