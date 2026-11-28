import { useEffect, useMemo, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { buildFontFaceCss } from '../core/fontRegistry'
import { readPageReply } from '../core/messages'
import type { PageRequest } from '../core/messages'
import type { StudioAction } from '../core/studioActions'
import type { ThemeTokens } from '../core/types'
import { PopupApp } from './PopupApp'
import { useStudio } from './useStudio'
import '../ui.css'

async function sendPage(tabId: number | undefined, message: PageRequest): Promise<void> {
  if (tabId === undefined) throw new Error('No active tab.')
  const response: unknown = await chrome.tabs.sendMessage(tabId, message, { frameId: 0 })
  const reply = readPageReply(response)
  if (!reply?.ok) throw new Error(reply?.error ?? 'The active page is unavailable.')
}

async function saveAction(action: StudioAction): Promise<void> {
  const response: unknown = await chrome.runtime.sendMessage({ type: 'UPDATE_STUDIO', action })
  const reply = readPageReply(response)
  if (!reply?.ok) throw new Error(reply?.error ?? 'Could not save Studio changes.')
}

function ExtensionStudio() {
  const [tab, setTab] = useState<{ hostname: string; id?: number }>({ hostname: '' })
  const [shortcut, setShortcut] = useState('Alt+T')
  useEffect(() => {
    void chrome.tabs.query({ active: true, currentWindow: true }).then(([tab]) => {
      if (!tab?.url || tab.id === undefined) return
      const url = new URL(tab.url)
      if (url.protocol === 'http:' || url.protocol === 'https:') setTab({ id: tab.id, hostname: url.hostname })
    }).catch(() => {})
    void chrome.commands.getAll().then((commands) => {
      setShortcut(commands.find(({ name }) => name === 'toggle-theme')?.shortcut || 'Unassigned')
    }).catch(() => {})
  }, [])
  const adapter = useMemo(() => ({
    act: saveAction,
    preview: (theme: ThemeTokens) =>
      sendPage(tab.id, { type: 'APPLY_THEME', theme }),
    pick: async () => {
      await sendPage(tab.id, { type: 'START_ELEMENT_PICKER' })
      window.close()
    },
  }), [tab.id])
  const studio = useStudio(tab.hostname, adapter)

  return <div className="ct-popup-root"><PopupApp studio={studio} hostname={tab.hostname}
    pick={adapter.pick} shortcut={shortcut} /></div>
}

const fonts = document.createElement('style')
fonts.textContent = buildFontFaceCss((path) => chrome.runtime.getURL(path))
document.head.append(fonts)
const root = document.getElementById('root')
if (root) createRoot(root).render(<ExtensionStudio />)
