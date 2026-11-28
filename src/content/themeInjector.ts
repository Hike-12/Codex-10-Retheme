import { startElementPicker } from './elementPicker'
import { registerSnapshotCapture } from './snapshotCapture'
import { createThemeProgressOverlay } from './themeProgressOverlay'
import { readPageReply, readPageRequest } from '../core/messages'
import type { PageReply } from '../core/messages'
import { createDefaultState } from '../core/presets'
import { pageStatus, resolveSiteTheme, ruleForHost, themeById } from '../core/state'
import type { ExtensionState, PageStatus, ThemeTokens } from '../core/types'
import { ThemeEngine } from '../platform/domThemeEngine'
import { loadExtensionFonts, resolveExtensionUrl } from '../platform/extensionFonts'
import { createExtensionPaintCache } from '../platform/paintCache'
import { themeStorage } from '../platform/storage'

const hostname = window.location.hostname
const paintCache = createExtensionPaintCache(chrome.storage.local, window.location)
const showProgress = createThemeProgressOverlay(document, window)
let progress: number | null = null
const engine = new ThemeEngine(document, window, resolveExtensionUrl, undefined, (percent) => {
  progress = percent
  showProgress(percent)
  if (chrome.runtime?.id) void chrome.runtime.sendMessage({ type: 'THEME_PROGRESS_CHANGED', progress }).catch(() => {})
}, (entry) => { void paintCache.save(entry).catch(() => {}) })
let state = createDefaultState()
let status: PageStatus = { active: false }
let signature: string | undefined
let revision = 0
let previewThemeId: string | undefined
let ready = false
let draft: ThemeTokens | undefined
let stopPicker: (() => void) | undefined

function render(): void {
  const siteTheme = resolveSiteTheme(state, hostname)
  const theme = siteTheme && (draft ?? (previewThemeId ? themeById(state, previewThemeId) : undefined) ?? siteTheme)
  const hidden = ruleForHost(state, hostname)?.hiddenSelectors ?? []
  if (!theme) stopPicker?.()
  const next = JSON.stringify([theme, hidden])
  if (signature === next) return
  signature = next
  engine.apply(theme, hidden)
  if (theme) loadExtensionFonts(theme.typography.fontFamilyId)
  const before = JSON.stringify(status)
  status = pageStatus(theme)
  if (JSON.stringify(status) === before) return
  void chrome.runtime.sendMessage({ type: 'PAGE_STATUS_CHANGED', status }).catch(() => {})
}

function acceptState(value: ExtensionState): void {
  globalThis.chameleonFullThemeStarted = true
  ready = true
  revision++
  state = value
  previewThemeId = undefined
  draft = undefined
  render()
}

async function refresh(): Promise<void> {
  const before = revision
  const current = await themeStorage.getState()
  if (before === revision) acceptState(current)
}

themeStorage.onStateChanged(acceptState)
const initialized = Promise.all([themeStorage.getState(), paintCache.load().catch(() => undefined)]).then(([current, cached]) => {
  if (ready) return
  engine.restorePaintCache(cached)
  acceptState(current)
})
registerSnapshotCapture()

chrome.runtime.onMessage.addListener((message: unknown, _sender, respond: (reply: PageReply) => void) => {
  const request = readPageRequest(message)
  if (!request) return false

  const handle = async (): Promise<PageReply> => {
    if (!ready) await initialized
    switch (request.type) {
      case 'TOGGLE_SITE_THEME': {
        const reply: unknown = await chrome.runtime.sendMessage({ type: 'TOGGLE_PERSISTED_SITE' })
        const result = readPageReply(reply)
        if (!result?.ok) return result ?? { ok: false, error: 'Site toggle failed.' }
        await refresh()
        break
      }
      case 'APPLY_THEME':
        if (!request.theme && request.themeId === undefined) {
          await refresh()
          break
        }
        if (request.themeId !== undefined && !themeById(state, request.themeId)) {
          return { ok: false, error: 'Theme not found.' }
        }
        draft = request.theme
        previewThemeId = request.themeId
        render()
        break
      case 'START_ELEMENT_PICKER':
        if (!status.active) return { ok: false, error: 'Turn on this site to pick elements.' }
        stopPicker?.()
        stopPicker = startElementPicker(document, window, status.accent, async (selector) => {
          const response: unknown = await chrome.runtime.sendMessage({
            type: 'UPDATE_STUDIO', action: { type: 'hide', hostname, selector },
          })
          const reply = readPageReply(response)
          if (!reply?.ok) throw new Error(reply?.error ?? 'Could not hide element.')
          await refresh()
        })
        break
      case 'GET_PAGE_STATUS':
        return { ok: true, status, progress }
    }
    return { ok: true, status }
  }

  void handle().then(respond, () => respond({ ok: false, error: 'Could not update this page.' }))
  return true
})

void initialized.catch(() => {
  globalThis.chameleonFullThemeStarted = true
  engine.clear()
})
