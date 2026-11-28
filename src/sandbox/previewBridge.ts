import { startElementPicker } from '../content/elementPicker'
import { record } from '../core/state'
import { readTheme } from '../core/themePack'
import type { ThemeTokens } from '../core/types'
import { ThemeEngine } from '../platform/domThemeEngine'
import type { PreviewEvent, PreviewSide } from './previewProtocol'

function connect(port: MessagePort, side: PreviewSide, studioOrigin: string) {
  const engine = new ThemeEngine(document, window, (path) => new URL(path, studioOrigin).href, undefined,
    (percent) => send({ type: 'progress', percent }))
  let current: ThemeTokens | null = null
  let stopPicker: (() => void) | undefined
  let scrollFrame = 0
  function send(message: PreviewEvent) { port.postMessage(message) }

  port.onmessage = (event: MessageEvent<unknown>) => {
    const { type, theme, hidden, x, y } = record(event.data)
    if (side === 'before') {
      if (type === 'scroll' && typeof x === 'number' && typeof y === 'number') {
        window.scrollTo({ left: x, top: y, behavior: 'instant' })
      }
      return
    }
    if (type === 'theme') {
      const next = theme === null ? null : readTheme(theme)
      if (theme !== null && !next) return
      const selectors = Array.isArray(hidden) ? hidden.filter((item): item is string => typeof item === 'string') : []
      current = next
      if (!current) stopPicker?.()
      engine.apply(current, selectors)
    }
    if (type === 'pick' && current) {
      stopPicker?.()
      stopPicker = startElementPicker(document, window, current.colors.accent, (selector) => send({ type: 'hide', selector }))
    }
  }

  if (side === 'after') {
    window.addEventListener('scroll', () => {
      if (scrollFrame) return
      scrollFrame = window.requestAnimationFrame(() => {
        scrollFrame = 0
        send({ type: 'scroll', x: window.scrollX, y: window.scrollY })
      })
    }, { passive: true })
    window.addEventListener('keydown', (event) => {
      if (!event.altKey || event.ctrlKey || event.shiftKey || event.code !== 'KeyT') return
      event.preventDefault()
      send({ type: 'toggle' })
    })
  }
  send({ type: 'ready' })
}

const script = document.currentScript
if (window.parent !== window && script instanceof HTMLScriptElement) {
  const origin = new URL(script.src).origin
  function receive(event: MessageEvent<unknown>) {
    const port = event.ports[0]
    if (event.source !== window.parent || event.origin !== origin || !port) return
    const { type, side } = record(event.data)
    if (type !== 'chameleon:connect' || (side !== 'before' && side !== 'after')) return
    window.removeEventListener('message', receive)
    connect(port, side, origin)
  }
  window.addEventListener('message', receive)
  window.parent.postMessage({ type: 'chameleon:available' }, origin)
}
