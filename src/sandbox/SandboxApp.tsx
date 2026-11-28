import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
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

export function SandboxApp() {
  const [site, setSite] = useState<SiteId>('docs')
  const [install, setInstall] = useState(false)
  const [preview, setPreview] = useState<Document | null>(null)
  const [pickerRun, setPickerRun] = useState(0)
  const stopPicker = useRef<(() => void) | undefined>(undefined)
  const hostname = sites[site].hostname
  const adapter = useMemo(() => ({ act: themeStorage.act }), [])
  const studio = useStudio(hostname, adapter)
  const onDocument = useCallback((document: Document | null) => setPreview(document), [])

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
    const view = preview?.defaultView
    if (!preview || !view) throw new Error('Preview not loaded.')
    stopPicker.current?.()
    setPickerRun((count) => count + 1)
    stopPicker.current = startElementPicker(preview, view, studio.theme.colors.accent, async (selector) => {
      await studio.act({ type: 'hide', hostname, selector })
    })
  }

  return <main className="play-shell">
    <aside className="play-studio">
      <PopupApp studio={studio} hostname={hostname} pick={pick} />
    </aside>
    <section className="play-main" aria-label="Live playground">
      <header className="play-top">
        <div className="play-brand"><img src="/icons/icon-32.png" alt="" width="24" height="24" />
          <div><h2>Chameleon Theme</h2><span>Live playground</span></div>
        </div>
        <button className="ct-button ct-primary" type="button" onClick={() => setInstall(true)}>Get Extension (Brave &amp; Chrome)</button>
      </header>
      <nav className="play-sites" aria-label="Preview websites">
        {siteIds.map((id) => <button className="ct-button" type="button" aria-pressed={site === id}
          key={id} onClick={() => setSite(id)}>{sites[id].label}</button>)}
      </nav>
      <div className="play-browser">
        <div className="play-address"><span aria-hidden="true">● ● ●</span><span>{hostname}</span><span>{sites[site].description}</span></div>
        <PreviewFrame site={site} key={site} theme={studio.active ? studio.previewTheme : null} pickerRun={pickerRun}
          hidden={studio.rule?.hiddenSelectors ?? noHidden} onDocument={onDocument} />
      </div>
      {install && <InstallGuide close={() => setInstall(false)} />}
    </section>
  </main>
}
