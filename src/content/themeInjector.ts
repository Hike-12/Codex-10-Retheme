import { readPageReply, readPageRequest } from '../core/messages'
import type { PageReply } from '../core/messages'
import { createDefaultState } from '../core/presets'
import { pageStatus, resolveSiteTheme, ruleForHost, themeById } from '../core/state'
import type { ExtensionState, PageStatus } from '../core/types'
import { ThemeEngine } from '../platform/domThemeEngine'
import { loadExtensionFonts, resolveExtensionUrl } from '../platform/extensionFonts'
import { themeStorage } from '../platform/storage'

const hostname = window.location.hostname
const engine = new ThemeEngine(document, window, resolveExtensionUrl)
let state = createDefaultState()
let status: PageStatus = { active: false }
let signature: string | undefined
let revision = 0
let previewThemeId: string | undefined
let ready = false

function render(): void {
  const siteTheme = resolveSiteTheme(state, hostname)
  const theme = siteTheme && previewThemeId ? themeById(state, previewThemeId) ?? siteTheme : siteTheme
  const hidden = ruleForHost(state, hostname)?.hiddenSelectors ?? []
  const next = JSON.stringify([theme, hidden])
  if (signature === next) return
  signature = next
  engine.apply(theme, hidden)
  if (theme) loadExtensionFonts(theme.typography.fontFamilyId)
  status = pageStatus(theme)
  void chrome.runtime.sendMessage({ type: 'PAGE_STATUS_CHANGED', status }).catch(() => {})
}

function acceptState(value: ExtensionState): void {
  ready = true
  revision++
  state = value
  previewThemeId = undefined
  render()
}

async function refresh(): Promise<void> {
  const before = revision
  const current = await themeStorage.getState()
  if (before === revision) acceptState(current)
}

themeStorage.onStateChanged(acceptState)
const initialized = refresh()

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
        if (request.themeId !== undefined && !themeById(state, request.themeId)) {
          return { ok: false, error: 'Theme not found.' }
        }
        previewThemeId = request.themeId
        render()
        break
      case 'GET_PAGE_STATUS':
        break
    }
    return { ok: true, status }
  }

  void handle().then(respond, () => respond({ ok: false, error: 'Could not update this page.' }))
  return true
})

void initialized.catch(() => engine.clear())
