export const variablesId = 'chameleon-theme-vars'
export const rulesId = 'chameleon-theme-rules'

type StyleId = typeof variablesId | typeof rulesId

export const rootSeedCss = ':root{--ct-bg:Canvas;--ct-text:CanvasText;}'

declare global {
  // Both content scripts are bundled independently in the same isolated world.
  var chameleonFullThemeStarted: boolean | undefined
  var chameleonConstructedSheets: WeakMap<HTMLStyleElement, CSSStyleSheet> | undefined
}

const constructedSheets = globalThis.chameleonConstructedSheets ??= new WeakMap()

function findStyle(document: Document, id: StyleId): HTMLStyleElement | null {
  return document.querySelector<HTMLStyleElement>(`style#${id}`)
}

export function writeThemeStyle(document: Document, id: StyleId, css: string): void {
  let style = findStyle(document, id)
  if (!style) {
    style = document.createElement('style')
    style.id = id
    ;(document.head ?? document.documentElement).append(style)
  }

  if (style.sheet) {
    if (style.textContent !== css) style.textContent = css
    if (style.sheet) return
  }

  let sheet = constructedSheets.get(style)
  if (!sheet) {
    sheet = new (document.defaultView?.CSSStyleSheet ?? CSSStyleSheet)()
    constructedSheets.set(style, sheet)
    document.adoptedStyleSheets = [...document.adoptedStyleSheets, sheet]
  }
  sheet.replaceSync(css)
}

export function withoutThemeStyles(document: Document, scan: () => void): void {
  const sheets = ([variablesId, rulesId] as const).flatMap((id) => {
    const style = findStyle(document, id)
    if (!style) return []
    const sheet = style.sheet ?? constructedSheets.get(style)
    return sheet && !sheet.disabled ? [sheet] : []
  })
  for (const sheet of sheets) sheet.disabled = true
  try {
    scan()
  } finally {
    for (const sheet of sheets) sheet.disabled = false
  }
}

export function removeThemeStyles(document: Document, keepVariables = false): void {
  for (const id of [variablesId, rulesId] as const) {
    if (keepVariables && id === variablesId) continue
    const style = findStyle(document, id)
    if (!style) continue
    const sheet = constructedSheets.get(style)
    if (sheet) {
      document.adoptedStyleSheets = document.adoptedStyleSheets.filter((current) => current !== sheet)
    }
    style.remove()
  }
}
