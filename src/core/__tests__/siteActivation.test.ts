import assert from 'node:assert/strict'
import { test } from 'node:test'
import { defaultTheme } from '../presets'
import { normalizeState, resolveSiteTheme, ruleForHost } from '../state'
import { createThemeStorage } from '../storage'

test('site activation is opt-in and remembered independently for each hostname', async () => {
  let stored: unknown
  const storage = createThemeStorage({
    read: async () => stored,
    write: async (value) => { stored = value },
    subscribe: () => () => {},
  })
  const hostname = 'example.com'
  assert.equal(resolveSiteTheme(await storage.getState(), hostname), null)
  await storage.act({ type: 'edit', hostname, theme: defaultTheme })
  assert.equal(resolveSiteTheme(await storage.getState(), hostname), null)

  await storage.toggleDomain(hostname)
  const enabled = await storage.getState()
  assert.equal(resolveSiteTheme(enabled, 'EXAMPLE.COM')?.id, defaultTheme.id)
  assert.equal(resolveSiteTheme(enabled, 'another.example'), null)

  await storage.act({ type: 'global', enabled: false })
  const paused = await storage.getState()
  assert.equal(resolveSiteTheme(paused, hostname), null)
  assert.equal(ruleForHost(paused, hostname)?.enabled, true)
  await storage.act({ type: 'global', enabled: true })
  assert.equal(resolveSiteTheme(await storage.getState(), hostname)?.id, defaultTheme.id)

  await storage.toggleDomain(hostname)
  assert.equal(resolveSiteTheme(await storage.getState(), hostname), null)
  await storage.act({ type: 'apply', hostname, themeId: defaultTheme.id })
  assert.equal(resolveSiteTheme(await storage.getState(), hostname)?.id, defaultTheme.id)
  await storage.act({ type: 'reset', hostname })
  assert.equal(resolveSiteTheme(await storage.getState(), hostname), null)
})

test('stored rules must explicitly enable theming', () => {
  const state = normalizeState({ domainRules: {
    'saved.example': { enabled: true },
    'legacy.example': {},
  } })
  assert.equal(resolveSiteTheme(state, 'saved.example')?.id, defaultTheme.id)
  assert.equal(resolveSiteTheme(state, 'legacy.example'), null)
})
