import { readBridgeRequest } from '../core/bridgeProtocol'
import type { BridgeReply, BridgeRequest } from '../core/bridgeProtocol'
import { record } from '../core/state'
import { themeQuotaMessage } from '../core/storage'
import { isTrustedStudioOrigin, studioOriginKey } from '../core/studioOrigin'
import { themeStorage } from '../platform/storage'
import { takeSnapshot } from './snapshotHandoff'

async function refreshTabs(hostname: string): Promise<void> {
  const tabs = await chrome.tabs.query({})
  await Promise.all(tabs.map(async (tab) => {
    if (tab.id === undefined || !tab.url || URL.parse(tab.url)?.hostname !== hostname) return
    await chrome.tabs.sendMessage(tab.id, { type: 'APPLY_THEME' }, { frameId: 0 }).catch(() => {})
  }))
}

async function relay(request: BridgeRequest, url: URL, tabId: number): Promise<BridgeReply> {
  const config = await chrome.storage.local.get(studioOriginKey)
  if (!isTrustedStudioOrigin(url.origin, config[studioOriginKey])) {
    return { type: 'BRIDGE_ERROR', message: 'This origin is not approved for Studio sync.' }
  }
  switch (request.type) {
    case 'STUDIO_PING':
      return { type: 'EXTENSION_PONG', version: chrome.runtime.getManifest().version, state: await themeStorage.getState() }
    case 'REQUEST_PENDING_SNAPSHOT': {
      if (url.searchParams.get('mode') !== 'snapshot' || url.searchParams.get('host') !== request.hostname) {
        return { type: 'BRIDGE_ERROR', message: 'Open this snapshot from the tab created by the extension.' }
      }
      const snapshot = await takeSnapshot(tabId, url.origin, request.token, request.hostname)
      return snapshot ? { type: 'PENDING_SNAPSHOT', snapshot } :
        { type: 'BRIDGE_ERROR', message: 'This snapshot has expired or was already opened. Capture the tab again.' }
    }
    case 'SYNC_THEME_UPSERT':
      return { type: 'EXTENSION_STATE_PUSH', state: await themeStorage.saveTheme(request.theme) }
    case 'SYNC_THEME_DELETE':
      return { type: 'EXTENSION_STATE_PUSH', state: await themeStorage.deleteTheme(request.themeId) }
    case 'SYNC_DOMAIN_RULE': {
      const state = await themeStorage.setDomainRule({ ...request.rule, updatedAt: Date.now() })
      await refreshTabs(request.rule.hostname).catch(() => {})
      return { type: 'EXTENSION_STATE_PUSH', state }
    }
    case 'SYNC_STUDIO_ACTION': {
      const state = await themeStorage.act(request.action)
      if ('hostname' in request.action) await refreshTabs(request.action.hostname).catch(() => {})
      return { type: 'EXTENSION_STATE_PUSH', state }
    }
  }
}

export function registerStudioRelay(): void {
  chrome.runtime.onMessage.addListener((message: unknown, sender, respond: (reply: BridgeReply) => void) => {
    const { type, request: raw } = record(message)
    if (type !== 'STUDIO_BRIDGE_REQUEST' || sender.id !== chrome.runtime.id ||
        sender.frameId !== 0 || sender.tab?.id === undefined || !sender.url ||
        (sender.documentLifecycle && sender.documentLifecycle !== 'active')) return false
    const url = URL.parse(sender.url)
    const request = readBridgeRequest(raw)
    if (!url || !request || sender.origin !== url.origin) return false
    void relay(request, url, sender.tab.id).then(respond, (failure: unknown) => {
      respond({ type: 'BRIDGE_ERROR', message: failure instanceof Error && failure.message === themeQuotaMessage
        ? themeQuotaMessage : 'The extension could not complete this Studio request.' })
    })
    return true
  })
}
