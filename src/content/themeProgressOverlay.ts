export function createThemeProgressOverlay(document: Document, view: Window & typeof globalThis) {
  let host: HTMLDivElement | undefined
  let meter: HTMLProgressElement
  let label: HTMLSpanElement
  let timer: number | undefined
  let current: number | null = null

  function update() {
    if (current === null) return
    meter.value = current
    label.textContent = `Applying theme ${current}%`
  }

  function show() {
    timer = undefined
    if (current === null) return
    host = document.createElement('div')
    host.id = 'chameleon-theme-progress'
    host.dataset.chameleonUi = ''
    const shadow = host.attachShadow({ mode: 'closed' })
    const sheet = new view.CSSStyleSheet()
    sheet.replaceSync(`
      :host{all:initial!important;display:block!important;position:fixed!important;inset:0 0 auto!important;z-index:2147483647!important;pointer-events:none!important}
      progress{display:block;width:100%;height:3px;border:0;appearance:none;background:#293344}
      progress::-webkit-progress-bar{background:#293344}
      progress::-webkit-progress-value{background:#aec1f8}
      span{position:absolute;top:8px;right:12px;padding:4px 8px;border:1px solid #595f69;border-radius:6px;background:#151719;color:#eef0f1;font:12px/1.5 system-ui,sans-serif}
    `)
    shadow.adoptedStyleSheets = [sheet]
    meter = document.createElement('progress')
    meter.max = 100
    meter.setAttribute('aria-label', 'Applying theme')
    label = document.createElement('span')
    label.setAttribute('aria-hidden', 'true')
    update()
    shadow.append(meter, label)
    document.documentElement.append(host)
  }

  return (percent: number | null): void => {
    current = percent
    if (percent === null) {
      view.clearTimeout(timer)
      timer = undefined
      host?.remove()
      host = undefined
    } else if (host) update()
    else timer ??= view.setTimeout(show, 120)
  }
}
