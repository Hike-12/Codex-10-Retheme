import { useEffect, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { readPageReply } from '../core/messages'
import type { PageStatus } from '../core/types'
import '../ui.css'

async function requestPage(type: 'GET_PAGE_STATUS' | 'TOGGLE_SITE_THEME'): Promise<PageStatus> {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true })
  if (tab?.id === undefined) throw new Error('No active tab.')
  const response: unknown = await chrome.tabs.sendMessage(tab.id, { type }, { frameId: 0 })
  const reply = readPageReply(response)
  if (!reply?.ok) throw new Error(reply?.error ?? 'No theme status available.')
  return reply.status
}

function Popup() {
  const [status, setStatus] = useState<PageStatus>()
  const [busy, setBusy] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    void requestPage('GET_PAGE_STATUS')
      .then(setStatus, () => setError('This page is unavailable. Open a website or reload the current tab.'))
      .finally(() => setBusy(false))
  }, [])

  function toggle() {
    setBusy(true)
    setError('')
    void requestPage('TOGGLE_SITE_THEME')
      .then(setStatus, () => setError('Could not change this site. Try reloading the tab.'))
      .finally(() => setBusy(false))
  }

  return (
    <main data-chameleon-ui className="w-72 border border-zinc-800 bg-zinc-950 p-5 text-sm text-zinc-100">
      <h1 className="text-base font-semibold">Chameleon Theme</h1>
      <p aria-live="polite" className="mt-2 text-zinc-400">
        {status?.active ? status.name : status ? 'Theme off for this site' : busy ? 'Checking this tab…' : error}
      </p>
      {status && (
        <button type="button" aria-pressed={status.active} disabled={busy} onClick={toggle}
          className="mt-4 min-h-10 w-full rounded-md border border-zinc-700 px-3 font-medium hover:bg-zinc-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-lime-300 disabled:opacity-60">
          Theme this site
        </button>
      )}
      {status && error && <p role="status" className="mt-3 text-zinc-400">{error}</p>}
    </main>
  )
}

const root = document.getElementById('root')
if (root) createRoot(root).render(<Popup />)
