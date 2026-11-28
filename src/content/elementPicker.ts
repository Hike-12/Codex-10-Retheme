import { iconPaths, iconStroke } from '../components/ui/iconPaths'

const hostId = 'chameleon-picker-host'
const activePickers = new WeakMap<Document, () => void>()

function unique(document: Document, selector: string, element: Element): boolean {
  const matches = document.querySelectorAll(selector)
  return matches.length === 1 && matches[0] === element
}

export function selectorFor(element: Element): string | null {
  const document = element.ownerDocument
  const parts: string[] = []
  let current: Element | null = element
  while (current) {
    const tag = CSS.escape(current.localName)
    const id = current.id && '#' + CSS.escape(current.id)
    const classes = [...current.classList].filter((name) => name.length < 80).slice(0, 2)
    const withClasses = tag + classes.map((name) => '.' + CSS.escape(name)).join('')
    for (const prefix of [id, withClasses]) {
      if (!prefix) continue
      const candidate = [prefix, ...parts].join(' > ')
      if (candidate.length <= 1024 && unique(document, candidate, element)) return candidate
    }
    const siblings = current.parentElement ? [...current.parentElement.children].filter((sibling) => sibling.localName === current?.localName) : []
    parts.unshift(siblings.length > 1 ? `${tag}:nth-of-type(${siblings.indexOf(current) + 1})` : tag)
    current = current.parentElement
  }
  const result = parts.join(' > ')
  return result.length <= 1024 && unique(document, result, element) ? result : null
}

export function startElementPicker(
  document: Document,
  view: Window & typeof globalThis,
  accent: string,
  onPick: (selector: string) => void | Promise<void>,
): () => void {
  activePickers.get(document)?.()
  const host = document.createElement('div')
  host.id = hostId
  host.dataset.chameleonUi = ''
  const shadow = host.attachShadow({ mode: 'closed' })
  const sheet = new view.CSSStyleSheet()
  sheet.replaceSync(`
    :host{all:initial!important;display:block!important;position:fixed!important;inset:0!important;z-index:2147483647!important;pointer-events:none!important;overflow:visible!important;color-scheme:dark!important}
    *{box-sizing:border-box}
    .tip,.tag{position:fixed;background:#141618;color:#fafafa;border:1px solid #505457;border-radius:6px;padding:8px 12px;font:600 12px/1.4 "Chameleon Space Grotesk",system-ui,sans-serif}
    .tip{top:12px;left:50%;translate:-50%;display:flex;align-items:center;gap:8px;width:max-content;max-width:calc(100% - 24px)}
    .tip svg{flex:none}
    .tag{padding:4px 7px;max-width:80vw;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-family:monospace}
    .box{position:fixed;outline:2px solid var(--picker-accent,#bded9a);outline-offset:-2px;background:color-mix(in srgb,var(--picker-accent,#bded9a) 11%,transparent)}
    [hidden]{display:none!important}
  `)
  shadow.adoptedStyleSheets = [sheet]
  const box = document.createElement('div')
  const tag = document.createElement('div')
  const tip = document.createElement('div')
  box.className = 'box'
  tag.className = 'tag'
  tip.className = 'tip'
  tip.setAttribute('role', 'status')
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg')
  const path = document.createElementNS(svg.namespaceURI, 'path')
  svg.setAttribute('viewBox', '0 0 24 24')
  svg.setAttribute('width', '16')
  svg.setAttribute('height', '16')
  svg.setAttribute('fill', 'none')
  svg.setAttribute('stroke', 'currentColor')
  svg.setAttribute('stroke-width', String(iconStroke))
  svg.setAttribute('stroke-linecap', 'round')
  svg.setAttribute('stroke-linejoin', 'round')
  svg.setAttribute('aria-hidden', 'true')
  path.setAttribute('d', iconPaths.target)
  svg.append(path)
  tip.append(svg, 'Click to hide element. Esc to cancel.')
  box.style.setProperty('--picker-accent', accent)
  box.hidden = tag.hidden = true
  shadow.append(box, tag, tip)
  document.documentElement.append(host)
  const listeners = new view.AbortController()
  const options = { capture: true, signal: listeners.signal }
  let x = 0
  let y = 0
  let frame = 0

  function targetAt(x: number, y: number): Element | null {
    return pickable(document.elementFromPoint(x, y))
  }

  function pickable(target: Element | null): Element | null {
    return target && !target.closest(`head,#${hostId},[data-chameleon-ui]`) &&
      target !== document.body && target !== document.documentElement ? target : null
  }

  function draw() {
    frame = 0
    const target = targetAt(x, y)
    box.hidden = tag.hidden = !target
    if (!target) return
    const rect = target.getBoundingClientRect()
    box.style.left = `${rect.left}px`
    box.style.top = `${rect.top}px`
    box.style.width = `${rect.width}px`
    box.style.height = `${rect.height}px`
    tag.textContent = target.localName + (target.id ? '#' + target.id : [...target.classList].slice(0, 2).map((name) => '.' + name).join(''))
    tag.style.left = `${Math.max(4, Math.min(rect.left, view.innerWidth - tag.offsetWidth - 4))}px`
    tag.style.top = `${rect.top > 28 ? rect.top - 26 : Math.max(4, rect.top + 3)}px`
  }

  function schedule() {
    if (!frame) frame = view.requestAnimationFrame(draw)
  }

  function stop() {
    if (activePickers.get(document) === stop) activePickers.delete(document)
    listeners.abort()
    view.cancelAnimationFrame(frame)
    host.remove()
  }

  activePickers.set(document, stop)

  function intercept(event: Event): void {
    event.preventDefault()
    event.stopImmediatePropagation()
  }

  for (const type of ['pointerdown', 'pointerup', 'mousedown', 'mouseup', 'auxclick', 'contextmenu']) {
    view.addEventListener(type, intercept, options)
  }
  view.addEventListener('pointermove', (event) => {
    x = event.clientX
    y = event.clientY
    schedule()
  }, options)
  view.addEventListener('scroll', schedule, options)
  view.addEventListener('resize', schedule, options)
  view.addEventListener('keydown', (event) => {
    if (event.key !== 'Escape') return
    event.preventDefault()
    event.stopImmediatePropagation()
    stop()
  }, options)
  view.addEventListener('click', (event) => {
    intercept(event)
    const target = event.detail === 0 && event.target instanceof view.Element
      ? pickable(event.target)
      : targetAt(event.clientX, event.clientY)
    const selector = target && selectorFor(target)
    if (!selector) return
    stop()
    void Promise.resolve().then(() => onPick(selector)).catch((error: unknown) => console.error('Chameleon could not hide the element.', error))
  }, options)
  return stop
}
