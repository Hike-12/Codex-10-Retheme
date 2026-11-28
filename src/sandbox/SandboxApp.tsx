import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { record } from '../core/state'
import { Icon } from '../components/ui/Icon'
import { startElementPicker } from '../content/elementPicker'
import { themeStorage } from '../platform/storage'
import { PopupApp } from '../popup/PopupApp'
import { useStudio } from '../popup/useStudio'
import { InstallGuide } from './InstallGuide'
import { PreviewFrame } from './PreviewFrame'
import { sites } from './sites'
import type { SiteId } from './sites'
import './sandbox.css'

const siteIds: readonly SiteId[] = ['docs', 'dashboard', 'feed', 'store']
const noHidden: readonly string[] = []

interface LiveWebsite {
  id: number
  hostname: string
  html: string
}

type WebsiteRequest = { type: 'idle' | 'loading' } | { type: 'error'; message: string }

export function SandboxApp() {
  const [site, setSite] = useState<SiteId>('docs')
  const [address, setAddress] = useState('')
  const [live, setLive] = useState<LiveWebsite>()
  const [websiteRequest, setWebsiteRequest] = useState<WebsiteRequest>({ type: 'idle' })
  const [install, setInstall] = useState(false)
  const [preview, setPreview] = useState<Document | null>(null)
  const [pickerRun, setPickerRun] = useState(0)
  const fetchId = useRef(0)
  const inflight = useRef<AbortController>(undefined)
  const stopPicker = useRef<(() => void) | undefined>(undefined)
  const hostname = live?.hostname ?? sites[site].hostname
  const adapter = useMemo(() => ({ act: themeStorage.act }), [])
  const studio = useStudio(hostname, adapter)
  const onDocument = useCallback((document: Document | null) => setPreview(document), [])

  useEffect(() => () => inflight.current?.abort(), [])

  function chooseDemo(next: SiteId) {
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
      setLive({ id, hostname: loadedHostname, html })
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
      void themeStorage.act({ type: 'site', hostname, enabled: !(studio.rule?.enabled ?? true) }).catch(() => {})
    }
    window.addEventListener('keydown', toggle)
    preview?.addEventListener('keydown', toggle)
    return () => {
      window.removeEventListener('keydown', toggle)
      preview?.removeEventListener('keydown', toggle)
    }
  }, [hostname, preview, studio.rule?.enabled])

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

  return <main className="play-shell">
    <header className="play-header">
      <div className="play-top">
        <div className="play-brand"><Icon name="studio" size={20} /><span>Chameleon Theme</span></div>
        <button className="ct-button ct-primary" type="button" onClick={() => setInstall(true)}>Get Extension (Brave &amp; Chrome)</button>
      </div>
      <div className="play-intro">
        <h1>Website theme playground</h1>
        <p>Try a theme on a demo or preview a public website.</p>
      </div>
    </header>
    <aside className="play-studio">
      <PopupApp studio={studio} hostname={hostname} pick={pick} />
    </aside>
    <section className="play-main" aria-label="Live playground">
      <div className="play-sources">
        <form className="play-url" onSubmit={(event) => { event.preventDefault(); void loadWebsite() }}>
          <label className="sr-only" htmlFor="play-url">Website URL</label>
          <input id="play-url" className="ct-field" type="text" inputMode="url" maxLength={4096}
            required value={address} onChange={(event) => setAddress(event.currentTarget.value)}
            placeholder="Paste any website URL, e.g. https://news.ycombinator.com" />
          <button className="ct-button ct-primary" type="submit">Fetch &amp; Customize</button>
        </form>
        <nav className="play-sites" aria-label="Preview websites">
          {siteIds.map((id) => <button className="ct-button" type="button" aria-pressed={!live && site === id}
            key={id} onClick={() => chooseDemo(id)}>{sites[id].label}</button>)}
        </nav>
        {websiteRequest.type === 'loading' && <p className="ct-meta" role="status">Fetching website…</p>}
        {websiteRequest.type === 'error' && <p className="ct-error" role="alert">{websiteRequest.message}</p>}
      </div>
      <div className="play-browser">
        <div className="play-address"><Icon name="browser" /><span>{hostname}</span>
          <span>{live ? 'Live website' : sites[site].description}</span></div>
        {live ? <PreviewFrame key={live.id} {...comparison} remote={{ html: live.html, onEvent: (event) => {
          if (event.type === 'hide') void studio.act({ type: 'hide', hostname, selector: event.selector })
          if (event.type === 'toggle') void studio.act({ type: 'site', hostname, enabled: !(studio.rule?.enabled ?? true) })
        } }} /> : <PreviewFrame key={site} site={site} {...comparison} />}
      </div>
      {install && <InstallGuide close={() => setInstall(false)} />}
    </section>
  </main>
}
