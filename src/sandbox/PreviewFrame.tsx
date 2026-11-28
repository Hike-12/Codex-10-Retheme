import { useEffect, useRef, useState } from 'react'
import type { PointerEvent } from 'react'
import { Icon } from '../components/ui/Icon'
import { WorkProgress } from '../components/ui/WorkProgress'
import { record } from '../core/state'
import { readThemeProgress } from '../core/themeProgress'
import type { ThemeTokens } from '../core/types'
import { ThemeEngine } from '../platform/domThemeEngine'
import { connectFixtures } from './fixtureInteractions'
import type { ConnectPreview, PreviewCommand, PreviewEvent, PreviewSide } from './previewProtocol'
import { fixtureHtml } from './sites'
import type { SiteId } from './sites'

type RemoteEvent = Extract<PreviewEvent, { type: 'hide' | 'toggle' }>
type Source = { site: SiteId; remote?: never } | {
  site?: never
  remote: { html: string; snapshot?: boolean; onEvent: (event: RemoteEvent) => void }
}

export function PreviewFrame({ site, remote, theme, hidden, pickerRun, onDocument }: Source & {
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
  const ports = useRef<Partial<Record<PreviewSide, MessagePort>>>({})
  const acknowledged = useRef({ before: false, after: false })
  const [split, setSplit] = useState(32)
  const [ready, setReady] = useState(false)
  const [failed, setFailed] = useState(false)
  const [themeProgress, setThemeProgress] = useState<number | null>(null)
  const lastPicker = useRef(pickerRun)
  const stage = useRef<HTMLDivElement>(null)
  const remoteEvent = useRef(remote?.onEvent)
  const isolated = Boolean(remote)
  const html = remote ? remote.html : fixtureHtml(site)

  useEffect(() => { remoteEvent.current = remote?.onEvent }, [remote?.onEvent])

  function send(side: PreviewSide, command: PreviewCommand) {
    ports.current[side]?.postMessage(command)
  }

  function connect(side: PreviewSide, frame: HTMLIFrameElement | null) {
    if (ports.current[side] || !frame?.contentWindow) return
    const channel = new MessageChannel()
    ports.current[side] = channel.port1
    channel.port1.onmessage = (event: MessageEvent<unknown>) => {
      const { type, x, y, selector, percent } = record(event.data)
      if (type === 'ready') {
        acknowledged.current[side] = true
        if (acknowledged.current.before && acknowledged.current.after) setReady(true)
      }
      if (side !== 'after') return
      if (type === 'progress') {
        const value = readThemeProgress(percent)
        if (value !== undefined) setThemeProgress(value)
      }
      if (type === 'scroll' && typeof x === 'number' && typeof y === 'number') send('before', { type, x, y })
      if (type === 'toggle') remoteEvent.current?.({ type })
      if (type === 'hide' && typeof selector === 'string' && selector.length <= 1024) {
        remoteEvent.current?.({ type, selector })
      }
    }
    const message: ConnectPreview = { type: 'chameleon:connect', side }
    frame.contentWindow.postMessage(message, '*', [channel.port2])
  }

  useEffect(() => {
    if (!isolated) return
    function available(event: MessageEvent<unknown>) {
      if (event.origin !== 'null' || record(event.data).type !== 'chameleon:available') return
      if (event.source === before.current?.contentWindow) connect('before', before.current)
      if (event.source === after.current?.contentWindow) connect('after', after.current)
    }
    window.addEventListener('message', available)
    return () => {
      window.removeEventListener('message', available)
      for (const port of Object.values(ports.current)) port.close()
      ports.current = {}
    }
  }, [isolated])

  useEffect(() => {
    if (!isolated || ready) return
    const timer = window.setTimeout(() => setFailed(true), 12_000)
    return () => window.clearTimeout(timer)
  }, [isolated, ready])

  useEffect(() => () => {
    connection.current?.()
    engine.current?.clear()
    onDocument(null)
  }, [onDocument])

  useEffect(() => {
    engine.current?.apply(theme, hidden)
    if (isolated && ready) send('after', { type: 'theme', theme, hidden })
  }, [hidden, isolated, ready, theme])

  useEffect(() => {
    if (lastPicker.current !== pickerRun && (!isolated || ready)) {
      lastPicker.current = pickerRun
      setSplit(0)
      if (isolated) send('after', { type: 'pick' })
    }
  }, [isolated, pickerRun, ready])

  function load(which: PreviewSide) {
    if (isolated) {
      connect(which, which === 'before' ? before.current : after.current)
      return
    }
    loaded.current[which] = true
    const themed = after.current?.contentDocument
    const original = before.current?.contentDocument
    if (!loaded.current.after || !loaded.current.before || !themed?.defaultView || !original) return
    connection.current?.()
    engine.current?.clear()
    engine.current = new ThemeEngine(themed, themed.defaultView, (path) => `/${path}`, () => setReady(true), setThemeProgress)
    engine.current.apply(theme, hidden)
    connection.current = connectFixtures(themed, original)
    onDocument(themed)
  }

  function move(event: PointerEvent) {
    const bounds = stage.current?.getBoundingClientRect()
    if (bounds) setSplit(Math.round(Math.min(100, Math.max(0, 100 * (event.clientX - bounds.left) / bounds.width))))
  }

  const sandbox = remote?.snapshot ? 'allow-scripts' :
    isolated ? 'allow-scripts allow-popups allow-popups-to-escape-sandbox' : undefined

  return <div className="play-preview">
    <div className="play-compare">
      <span>Original</span>
      <input className="ct-range" type="range" min={0} max={100} value={split} aria-label="Before and after comparison"
        onChange={(event) => setSplit(event.currentTarget.valueAsNumber)} />
      <span>Themed</span>
    </div>
    <div ref={stage} className="play-stage" data-preview-stage aria-busy={!ready && !failed}>
      <iframe ref={after} title="Themed website" tabIndex={ready ? 0 : -1} sandbox={sandbox}
        srcDoc={html} onLoad={() => load('after')} />
      <iframe ref={before} title="Original website" tabIndex={-1} aria-hidden="true" srcDoc={html}
        sandbox={sandbox} onLoad={() => load('before')} className="play-original" style={{ clipPath: `inset(0 ${100 - split}% 0 0)` }} />
      <div aria-hidden="true" className="play-wipe" style={{ left: `${split}%` }}
        onPointerDown={(event) => { event.currentTarget.setPointerCapture(event.pointerId); move(event) }}
        onPointerMove={(event) => { if (event.currentTarget.hasPointerCapture(event.pointerId)) move(event) }}>
        <span><Icon name="compare" size={20} /></span>
      </div>
      {!ready && <div className="play-loading">
        {failed && <p role="status">Could not start the preview. Try another URL or a demo site.</p>}
      </div>}
      {!failed && <div className="play-frame-progress">
        {themeProgress !== null ? <WorkProgress label="Applying theme" value={themeProgress} /> :
          !ready && <WorkProgress label="Preparing preview" />}
      </div>}
    </div>
  </div>
}
