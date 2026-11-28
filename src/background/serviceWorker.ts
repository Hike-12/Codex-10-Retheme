import { pageTarget } from '../core/pageTarget'
import { readPageReply, readWorkerRequest } from '../core/messages'
import type { PageReply } from '../core/messages'
import { pageStatus, resolveSiteTheme } from '../core/state'
import { themeQuotaMessage } from '../core/storage'
import type { PageStatus } from '../core/types'
import { themeStorage } from '../platform/storage'
import { registerStudioLauncher } from './openStudio'
import { registerSnapshotCleanup } from './snapshotHandoff'
import { registerStudioConfiguration } from './studioRegistration'
import { registerStudioRelay } from './studioRelay'

registerStudioLauncher()
registerSnapshotCleanup()
registerStudioRelay()
registerStudioConfiguration()

async function setBadge(tabId: number, status: PageStatus): Promise<void> {
  if (status.active) await chrome.action.setBadgeBackgroundColor({ tabId, color: status.accent })
  await chrome.action.setBadgeText({ tabId, text: status.active ? 'ON' : '' })
}

async function relay(tabId: number, type: 'GET_PAGE_STATUS' | 'TOGGLE_SITE_THEME'): Promise<void> {
  const tab = await chrome.tabs.get(tabId).catch(() => undefined)
  if (pageTarget(tab?.pendingUrl ?? tab?.url).kind !== 'site') {
    await setBadge(tabId, { active: false })
    return
  }
  const response: unknown = await chrome.tabs.sendMessage(tabId, { type }, { frameId: 0 }).catch(() => null)
  const reply = readPageReply(response)
  await setBadge(tabId, reply?.ok ? reply.status : { active: false })
}

chrome.runtime.onMessage.addListener((message: unknown, sender, respond: (reply: PageReply) => void) => {
  const request = readWorkerRequest(message)
  if (!request || !sender.url) return false
  const tabId = sender.tab?.id
  if (request.type === 'UPDATE_STUDIO') {
    const fromPopup = sender.url === chrome.runtime.getURL('popup.html')
    const action = request.action
    const fromPicker = action.type === 'hide' && tabId !== undefined && sender.frameId === 0 &&
      new URL(sender.url).hostname === action.hostname
    if (!fromPopup && !fromPicker) return false
    void themeStorage.act(action).then(
      () => respond({ ok: true, status: { active: false } }),
      (failure: unknown) => respond({ ok: false, error: failure instanceof Error && failure.message === themeQuotaMessage
        ? themeQuotaMessage : 'Could not save Studio changes.' }),
    )
    return true
  }
  if (tabId === undefined || sender.frameId !== 0) return false
  const url = new URL(sender.url)
  if (!url.hostname || !['http:', 'https:', 'ftp:'].includes(url.protocol)) return false

  const handle = async (): Promise<PageReply> => {
    if (request.type === 'PAGE_STATUS_CHANGED') {
      await setBadge(tabId, request.status)
      return { ok: true, status: request.status }
    }
    const state = await themeStorage.toggleDomain(url.hostname)
    const status = pageStatus(resolveSiteTheme(state, url.hostname))
    await setBadge(tabId, status)
    return { ok: true, status }
  }

  void handle().then(respond, () => respond({ ok: false, error: 'Could not update extension state.' }))
  return true
})

chrome.commands.onCommand.addListener((command, tab) => {
  if (command !== 'toggle-theme') return
  void (async () => {
    const active = tab ?? (await chrome.tabs.query({ active: true, lastFocusedWindow: true }))[0]
    if (active?.id !== undefined) await relay(active.id, 'TOGGLE_SITE_THEME')
  })().catch(() => {})
})

chrome.tabs.onActivated.addListener(({ tabId }) => {
  void relay(tabId, 'GET_PAGE_STATUS').catch(() => {})
})

chrome.tabs.onUpdated.addListener((tabId, change) => {
  if (change.status === 'loading') void setBadge(tabId, { active: false }).catch(() => {})
  if (change.status === 'complete') void relay(tabId, 'GET_PAGE_STATUS').catch(() => {})
})
