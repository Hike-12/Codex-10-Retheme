import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react'
import { record } from '../core/state'
import { Icon } from '../components/ui/Icon'
import { WorkProgress } from '../components/ui/WorkProgress'
import { startElementPicker } from '../content/elementPicker'
import { PopupApp } from '../popup/PopupApp'
import { useStudio } from '../popup/useStudio'
import { createExtensionStudio } from './extensionStudio'
import { InstallGuide } from './InstallGuide'
import { PreviewFrame } from './PreviewFrame'
import { sites } from './sites'
import type { SiteId } from './sites'
import { readSnapshotLaunch, snapshotPreview } from './snapshotPreview'
import './sandbox.css'

const siteIds: readonly SiteId[] = ['docs', 'dashboard', 'feed', 'store']
const noHidden: readonly string[] = []

interface LiveWebsite {
  id: number
  hostname: string
  html: string
  source: 'website' | 'snapshot'
}

type WebsiteRequest = { type: 'idle' | 'loading' } | { type: 'error'; message: string }

export function SandboxApp() {
  const [site, setSite] = useState<SiteId>('docs')
  const [address, setAddress] = useState('')
  const [live, setLive] = useState<LiveWebsite>()
  const [launch] = useState(readSnapshotLaunch)
  const [websiteRequest, setWebsiteRequest] = useState<WebsiteRequest>(() => launch === 'missing'
    ? { type: 'error', message: 'This snapshot was already opened or is unavailable. Capture the tab again.' }
    : launch ? { type: 'loading' } : { type: 'idle' })
  const [install, setInstall] = useState(false)
  const [preview, setPreview] = useState<Document | null>(null)
  const [pickerRun, setPickerRun] = useState(0)
  const fetchId = useRef(0)
  const inflight = useRef<AbortController>(undefined)
  const stopPicker = useRef<(() => void) | undefined>(undefined)
  const hostname = live?.hostname ?? sites[site].hostname
  const extension = useMemo(createExtensionStudio, [])
  const connection = useSyncExternalStore(extension.subscribeConnection, extension.getConnection)
  const adapter = useMemo(() => ({ act: extension.act, storage: extension }), [extension])
  useEffect(() => extension.start(), [extension])
  const studio = useStudio(hostname, adapter)
  const onDocument = useCallback((document: Document | null) => setPreview(document), [])

  useEffect(() => () => inflight.current?.abort(), [])

  useEffect(() => {
    if (!launch || launch === 'missing' || fetchId.current) return
    if (connection.kind === 'local') {
      setWebsiteRequest({ type: 'error', message: 'Connect the extension to open this tab snapshot.' })
    }
    if (connection.kind !== 'connected') return
    const id = ++fetchId.current
    setWebsiteRequest({ type: 'loading' })
    const url = new URL(window.location.href)
    url.hash = ''
    window.history.replaceState(null, '', url.href)
    void extension.requestSnapshot(launch.hostname, launch.token).then((snapshot) => {
      if (fetchId.current !== id) return
      setLive({ ...snapshot, id, source: 'snapshot', html: snapshotPreview(snapshot.html) })
      setWebsiteRequest({ type: 'idle' })
    }).catch((error: unknown) => {
      if (fetchId.current === id) setWebsiteRequest({
        type: 'error',
        message: error instanceof Error ? error.message : 'Could not open the tab snapshot.',
      })
    })
  }, [connection.kind, extension, launch])

  function chooseDemo(next: SiteId) {
    fetchId.current++
    inflight.current?.abort()
    setWebsiteRequest({ type: 'idle' })
    setLive(undefined)
    setSite(next)
  }

  async function loadWebsite() {
    inflight.current?.abort()
    const controller = new AbortController()
    inflight.current = controller
    const id = ++fetchId.current
    setWebsiteRequest({ type: 'loading' })
    try {
      let target: URL
      try {
        target = new URL(address.trim())
      } catch {
        throw new Error('Enter a full HTTP or HTTPS website URL.')
      }
      if (target.protocol !== 'http:' && target.protocol !== 'https:') {
        throw new Error('Enter a full HTTP or HTTPS website URL.')
      }
      const query = new URLSearchParams({ url: target.href })
      const response = await fetch(`/api/proxy?${query}`, { signal: controller.signal })
      if (!response.ok) {
        const raw: unknown = await response.json().catch(() => null)
        const { error } = record(raw)
        throw new Error(typeof error === 'string' ? error : 'Could not load this website. Try another URL or a demo site.')
      }
      const loadedHostname = response.headers.get('X-Chameleon-Hostname')
      if (!loadedHostname) throw new Error('The website proxy is unavailable. Try a demo site.')
      const html = await response.text()
      if (controller.signal.aborted) return
      setLive({ id, hostname: loadedHostname, html, source: 'website' })
      setWebsiteRequest({ type: 'idle' })
    } catch (error) {
      if (controller.signal.aborted) return
      setWebsiteRequest({
        type: 'error',
        message: error instanceof TypeError || !(error instanceof Error)
          ? 'Could not load this website. Try another URL or a demo site.' : error.message,
      })
    } finally {
      if (inflight.current === controller) inflight.current = undefined
    }
  }

  useEffect(() => {
    function toggle(event: KeyboardEvent) {
      if (!event.altKey || event.shiftKey || event.ctrlKey || event.code !== 'KeyT') return
      event.preventDefault()
      void adapter.act({ type: 'site', hostname, enabled: !(studio.rule?.enabled ?? true) }).catch(() => {})
    }
    window.addEventListener('keydown', toggle)
    preview?.addEventListener('keydown', toggle)
    return () => {
      window.removeEventListener('keydown', toggle)
      preview?.removeEventListener('keydown', toggle)
    }
  }, [adapter, hostname, preview, studio.rule?.enabled])

  useEffect(() => () => { stopPicker.current?.() }, [preview])
  useEffect(() => { if (!studio.active) stopPicker.current?.() }, [studio.active])

  async function pick() {
    if (live) {
      setPickerRun((count) => count + 1)
      return
    }
    const view = preview?.defaultView
    if (!preview || !view) throw new Error('Preview not loaded.')
    stopPicker.current?.()
    setPickerRun((count) => count + 1)
    stopPicker.current = startElementPicker(preview, view, studio.theme.colors.accent, async (selector) => {
      await studio.act({ type: 'hide', hostname, selector })
    })
  }

  const comparison = {
    theme: studio.active ? studio.previewTheme : null,
    pickerRun,
    hidden: studio.rule?.hiddenSelectors ?? noHidden,
    onDocument,
  }

  return <main className="play-shell" data-chameleon-ui>
    <header className="play-header">
      <div className="play-top">
        <div className="play-brand"><Icon name="studio" size={20} /><h1>Chameleon Theme</h1></div>
        <div className="play-connection">
          <a className="ct-button ct-quiet play-theme-link" href="#theme-studio">Edit theme</a>
          {connection.kind === 'connected' && <div className="play-sync-badge" role="status"
            title={`Extension version ${connection.version}`}>
            <i aria-hidden="true" />Extension Connected · Live Sync
          </div>}
          {connection.kind !== 'connected' && <button className="ct-button ct-quiet" type="button" onClick={() => setInstall(true)}>
            <Icon name="download" />Install Guide
          </button>}
          {connection.kind === 'connected' && connection.notice && <span className="ct-meta" role="status">{connection.notice}</span>}
        </div>
      </div>
    </header>
    <section className="play-main" aria-label="Live playground">
      <div className="play-sources">
        <form className="play-url" onSubmit={(event) => { event.preventDefault(); void loadWebsite() }}>
          <label className="sr-only" htmlFor="play-url">Website URL</label>
          <input id="play-url" className="ct-field" type="text" inputMode="url" maxLength={4096}
            required value={address} onChange={(event) => setAddress(event.currentTarget.value)}
            placeholder="https://example.com" />
          <button className="ct-button ct-primary" type="submit">Fetch &amp; Customize</button>
        </form>
        {websiteRequest.type === 'loading' && <WorkProgress
          label={launch && !inflight.current ? 'Opening tab snapshot' : 'Fetching website'} />}
        {websiteRequest.type === 'error' && <p className="ct-error" role="alert">{websiteRequest.message}</p>}
        <details className="play-fetch-help">
          <summary>Signed-in sites and preview errors</summary>
          <p><strong>Fetch &amp; Customize</strong> loads the URL from Vercel as a signed-out visitor.
            It does not send your browser cookies or login session.</p>
          <ul>
            <li><strong>403</strong> means the website refused the request. It may require sign-in or block automated requests.</li>
            <li><strong>404</strong> means the page was unavailable. Check the URL. Some sites also hide private pages from signed-out visitors.</li>
          </ul>
          <p>For signed-in pages, open the page in Chrome or Brave, then select <strong>Open in Full Studio</strong> in the
            Chameleon Theme extension to capture a preview. To theme the live page with working buttons and forms,
            use the extension popup on the original tab.</p>
        </details>
        <nav className="play-sites" aria-label="Preview websites">
          {siteIds.map((id) => <button className="ct-button" type="button" aria-pressed={!live && site === id}
            key={id} onClick={() => chooseDemo(id)}>{sites[id].label}</button>)}
        </nav>
      </div>
      <div className="play-browser">
        <div className="play-address"><Icon name="browser" /><span>{hostname}</span>
          <span>{live ? (live.source === 'snapshot' ? 'Tab snapshot' : 'Live website') : sites[site].description}</span></div>
        {live ? <PreviewFrame key={live.id} {...comparison} remote={{ html: live.html, snapshot: live.source === 'snapshot', onEvent: (event) => {
          if (event.type === 'hide') void studio.act({ type: 'hide', hostname, selector: event.selector })
          if (event.type === 'toggle') void studio.act({ type: 'site', hostname, enabled: !(studio.rule?.enabled ?? true) })
        } }} /> : <PreviewFrame key={site} site={site} {...comparison} />}
      </div>
      {install && <InstallGuide close={() => setInstall(false)} />}
    </section>
    <aside className="play-studio" id="theme-studio" tabIndex={-1}>
      <PopupApp studio={studio} hostname={hostname} pick={pick} embedded />
    </aside>
  </main>
}
