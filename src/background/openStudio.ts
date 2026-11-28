import { readBridgeHost, readTabSnapshot } from '../core/bridgeProtocol'
import { pageTarget } from '../core/pageTarget'
import { record } from '../core/state'
import { defaultStudioOrigin, readStudioOrigin, studioOriginKey } from '../core/studioOrigin'
import { holdSnapshot } from './snapshotHandoff'
import { syncStudioRegistration } from './studioRegistration'

async function openSnapshot(tabId: number, hostname: string): Promise<void> {
  const sourceTab = await chrome.tabs.get(tabId)
  const source = pageTarget(sourceTab.url)
  if (!sourceTab.active || source.kind !== 'site' || source.hostname !== hostname || sourceTab.pendingUrl) {
    throw new Error('The active page changed. Open the popup again and retry.')
  }
  const response: unknown = await chrome.tabs.sendMessage(tabId, { type: 'CAPTURE_TAB_SNAPSHOT' }, { frameId: 0 })
    .catch(() => { throw new Error('Reload the active tab to connect Chameleon, then retry.') })
  const { snapshot: raw, error } = record(response)
  const snapshot = readTabSnapshot(raw)
  if (!snapshot || snapshot.hostname !== hostname) {
    throw new Error(typeof error === 'string' ? error : 'Could not capture the active page.')
  }

  const config = await chrome.storage.local.get(studioOriginKey)
  const origin = readStudioOrigin(config[studioOriginKey]) ?? defaultStudioOrigin
  await syncStudioRegistration()
  const token = crypto.randomUUID()
  const url = new URL(origin)
  url.search = new URLSearchParams({ mode: 'snapshot', host: hostname }).toString()
  url.hash = new URLSearchParams({ snapshot: token }).toString()
  const studioTab = await chrome.tabs.create({ url: 'about:blank', active: false, windowId: sourceTab.windowId })
  if (studioTab.id === undefined) throw new Error('Could not open Full Studio.')
  try {
    await holdSnapshot(studioTab.id, origin, token, snapshot)
    await chrome.tabs.update(studioTab.id, { url: url.href, active: true })
  } catch (error) {
    await chrome.tabs.remove(studioTab.id).catch(() => {})
    throw error
  }
}

export function registerStudioLauncher(): void {
  chrome.runtime.onMessage.addListener((message: unknown, sender, respond) => {
    const { type, tabId, hostname } = record(message)
    if (type !== 'OPEN_STUDIO_SNAPSHOT' || sender.url !== chrome.runtime.getURL('popup.html') ||
        typeof tabId !== 'number' || !Number.isSafeInteger(tabId) || !readBridgeHost(hostname)) return false
    void openSnapshot(tabId, hostname).then(
      () => respond({ ok: true }),
      (error: unknown) => respond({ ok: false, error: error instanceof Error ? error.message : 'Could not open Full Studio.' }),
    )
    return true
  })
}
