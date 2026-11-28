import { useEffect, useMemo, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { pageTarget } from '../core/pageTarget'
import type { PageTarget } from '../core/pageTarget'
import { buildFontFaceCss } from '../core/fontRegistry'
import { readPageReply } from '../core/messages'
import type { PageRequest } from '../core/messages'
import { record } from '../core/state'
import type { StudioAction } from '../core/studioActions'
import { readThemeProgress } from '../core/themeProgress'
import type { ThemeTokens } from '../core/types'
import { PopupApp } from './PopupApp'
import { StudioDestination } from './StudioDestination'
import { useStudio } from './useStudio'
import '../ui.css'

async function sendPage(tabId: number | undefined, message: PageRequest) {
  if (tabId === undefined) throw new Error('No active tab.')
  const response: unknown = await chrome.tabs.sendMessage(tabId, message, { frameId: 0 })
  const reply = readPageReply(response)
  if (!reply?.ok) throw new Error(reply?.error ?? 'The active page is unavailable.')
  return reply
}

async function saveAction(action: StudioAction): Promise<void> {
  const response: unknown = await chrome.runtime.sendMessage({ type: 'UPDATE_STUDIO', action })
  const reply = readPageReply(response)
  if (!reply?.ok) throw new Error(reply?.error ?? 'Could not save Studio changes.')
}

async function openStudio(tabId: number, hostname: string): Promise<void> {
  const response: unknown = await chrome.runtime.sendMessage({ type: 'OPEN_STUDIO_SNAPSHOT', tabId, hostname })
  const { ok, error } = record(response)
  if (ok !== true) throw new Error(typeof error === 'string' ? error : 'Could not open Full Studio.')
  window.close()
}

function ExtensionStudio() {
  const [target, setTarget] = useState<PageTarget & { id?: number }>({ kind: 'unavailable' })
  const hostname = target.kind === 'site' ? target.hostname : ''
  const tabId = target.kind === 'site' ? target.id : undefined
  const [disconnectedTab, setDisconnectedTab] = useState<number>()
  const [shortcut, setShortcut] = useState('Alt+T')
  const [settings, setSettings] = useState(false)
  const [themeProgress, setThemeProgress] = useState<number | null>(null)
  useEffect(() => {
    void chrome.tabs.query({ active: true, currentWindow: true }).then(([tab]) => {
      const target = pageTarget(tab?.pendingUrl ?? tab?.url)
      setTarget(tab?.id === undefined ? target : { ...target, id: tab.id })
    }).catch(() => {})
    void chrome.commands.getAll().then((commands) => {
      setShortcut(commands.find(({ name }) => name === 'toggle-theme')?.shortcut || 'Unassigned')
    }).catch(() => {})
  }, [])
  useEffect(() => {
    if (tabId === undefined) return
    let current = true
    let updated = false
    function onProgress(message: unknown, sender: chrome.runtime.MessageSender) {
      if (sender.tab?.id !== tabId || sender.frameId !== 0) return
      const { type, progress } = record(message)
      if (type !== 'THEME_PROGRESS_CHANGED') return
      const value = readThemeProgress(progress)
      if (value === undefined) return
      updated = true
      setThemeProgress(value)
    }
    chrome.runtime.onMessage.addListener(onProgress)
    void sendPage(tabId, { type: 'GET_PAGE_STATUS' }).then(({ progress }) => {
      if (current && !updated) setThemeProgress(progress ?? null)
    }, () => {
      if (current) setDisconnectedTab(tabId)
    })
    return () => {
      current = false
      chrome.runtime.onMessage.removeListener(onProgress)
    }
  }, [tabId])
  const adapter = useMemo(() => ({
    act: saveAction,
    preview: (theme: ThemeTokens) =>
      sendPage(tabId, { type: 'APPLY_THEME', theme }),
    pick: async () => {
      await sendPage(tabId, { type: 'START_ELEMENT_PICKER' })
      window.close()
    },
  }), [tabId])
  const studio = useStudio(hostname, adapter)

  return <div className="ct-popup-root"><PopupApp studio={studio} hostname={hostname}
    openStudio={tabId !== undefined ? () => openStudio(tabId, hostname) : undefined}
    configureStudio={() => setSettings(true)}
    targetMessage={target.kind === 'system' ? 'Browser system pages cannot be themed' : undefined}
    connectionMessage={tabId !== undefined && disconnectedTab === tabId ? 'Reload this tab to connect Chameleon.' : undefined}
    pick={adapter.pick} shortcut={shortcut} themeProgress={themeProgress} />
    {settings && <StudioDestination close={() => setSettings(false)} />}
  </div>
}

const fonts = document.createElement('style')
fonts.textContent = buildFontFaceCss((path) => chrome.runtime.getURL(path))
document.head.append(fonts)
const root = document.getElementById('root')
if (root) createRoot(root).render(<ExtensionStudio />)
