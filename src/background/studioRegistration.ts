import { isTrustedStudioOrigin, readStudioOrigin, studioOriginKey } from '../core/studioOrigin'

const id = 'chameleon-custom-studio'
let pending = Promise.resolve()

export function syncStudioRegistration(): Promise<void> {
  const update = pending.then(async () => {
    const config = await chrome.storage.local.get(studioOriginKey)
    const origin = readStudioOrigin(config[studioOriginKey])
    const url = origin ? new URL(origin) : undefined
    const registered = (await chrome.scripting.getRegisteredContentScripts({ ids: [id] }))[0]
    const isStatic = url?.protocol === 'http:' ||
      (url?.protocol === 'https:' && /(?:^|\.)vercel\.app$/.test(url.hostname))
    if (!url || isStatic) {
      if (registered) await chrome.scripting.unregisterContentScripts({ ids: [id] })
      return
    }
    // Chrome match patterns cannot pin the port. The bridge checks the exact origin before any exchange.
    const matches = [`${url.protocol}//${url.hostname}/*`]
    if (registered?.matches?.[0] === matches[0]) return
    const script = { id, matches, js: ['studioBridge.js'], runAt: 'document_idle' } as const
    const entry = { ...script, js: [...script.js] }
    if (registered) await chrome.scripting.updateContentScripts([entry])
    else await chrome.scripting.registerContentScripts([entry])
  })
  pending = update.catch(() => {})
  return update
}

export function registerStudioConfiguration(): void {
  const refresh = () => { void syncStudioRegistration().catch(() => {}) }
  const runtime: typeof chrome.runtime & {
    onExtensionLoaded?: { addListener(listener: () => void): void }
  } = chrome.runtime
  const loaded = runtime.onExtensionLoaded ?? runtime.onInstalled
  loaded.addListener(() => {
    void syncStudioRegistration().then(reattachStudioTabs).catch(() => {})
  })
  chrome.runtime.onStartup.addListener(refresh)
  chrome.storage.onChanged.addListener((changes, area) => {
    if (area === 'local' && Object.hasOwn(changes, studioOriginKey)) refresh()
  })
}

async function reattachStudioTabs(): Promise<void> {
  const config = await chrome.storage.local.get(studioOriginKey)
  const tabs = await chrome.tabs.query({})
  await Promise.all(tabs.map(async (tab) => {
    const url = tab.url ? URL.parse(tab.url) : null
    if (tab.id === undefined || !url || !isTrustedStudioOrigin(url.origin, config[studioOriginKey])) return
    await chrome.scripting.executeScript({ target: { tabId: tab.id }, files: ['studioBridge.js'] }).catch(() => {})
  }))
}
