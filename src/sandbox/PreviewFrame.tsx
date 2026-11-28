import { useEffect, useRef, useState } from 'react'
import type { PointerEvent } from 'react'
import type { ThemeTokens } from '../core/types'
import { ThemeEngine } from '../platform/domThemeEngine'
import { connectFixtures } from './fixtureInteractions'
import { fixtureHtml } from './sites'
import type { SiteId } from './sites'

export function PreviewFrame({ site, theme, hidden, pickerRun, onDocument }: {
  site: SiteId
  theme: ThemeTokens | null
  hidden: readonly string[]
  pickerRun: number
  onDocument: (document: Document | null) => void
}) {
  const after = useRef<HTMLIFrameElement>(null)
  const before = useRef<HTMLIFrameElement>(null)
  const engine = useRef<ThemeEngine | undefined>(undefined)
  const connection = useRef<(() => void) | undefined>(undefined)
  const loaded = useRef({ before: false, after: false })
  const [split, setSplit] = useState(32)
  const [ready, setReady] = useState(false)
  const lastPicker = useRef(pickerRun)
  const stage = useRef<HTMLDivElement>(null)
  const html = fixtureHtml(site)

  useEffect(() => () => {
    connection.current?.()
    engine.current?.clear()
    onDocument(null)
  }, [onDocument])

  useEffect(() => {
    engine.current?.apply(theme, hidden)
  }, [theme, hidden])

  useEffect(() => {
    if (lastPicker.current !== pickerRun) {
      lastPicker.current = pickerRun
      setSplit(0)
    }
  }, [pickerRun])

  function load(which: 'before' | 'after') {
    loaded.current[which] = true
    const themed = after.current?.contentDocument
    const original = before.current?.contentDocument
    if (!loaded.current.after || !loaded.current.before || !themed?.defaultView || !original) return
    connection.current?.()
    engine.current?.clear()
    engine.current = new ThemeEngine(themed, themed.defaultView, (path) => `/${path}`)
    engine.current.apply(theme, hidden)
    connection.current = connectFixtures(themed, original)
    onDocument(themed)
    setReady(true)
  }

  function move(event: PointerEvent) {
    const bounds = stage.current?.getBoundingClientRect()
    if (bounds) setSplit(Math.round(Math.min(100, Math.max(0, 100 * (event.clientX - bounds.left) / bounds.width))))
  }

  return <div className="play-preview">
    <div className="play-compare">
      <span>Original</span>
      <input type="range" min={0} max={100} value={split} aria-label="Before and after comparison"
        onChange={(event) => setSplit(event.currentTarget.valueAsNumber)} />
      <span>Themed</span>
    </div>
    <div ref={stage} className="play-stage" data-preview-stage aria-busy={!ready}>
      <iframe ref={after} title="Themed website" tabIndex={ready ? 0 : -1} srcDoc={html} onLoad={() => load('after')} />
      <iframe ref={before} title="Original website" tabIndex={-1} aria-hidden="true" srcDoc={html}
        onLoad={() => load('before')} className="play-original" style={{ clipPath: `inset(0 ${100 - split}% 0 0)` }} />
      <div aria-hidden="true" className="play-wipe" style={{ left: `${split}%` }}
        onPointerDown={(event) => { event.currentTarget.setPointerCapture(event.pointerId); move(event) }}
        onPointerMove={(event) => { if (event.currentTarget.hasPointerCapture(event.pointerId)) move(event) }}>
        <span>‹ ›</span>
      </div>
      {!ready && <div className="play-loading" role="status">Loading website</div>}
    </div>
  </div>
}
