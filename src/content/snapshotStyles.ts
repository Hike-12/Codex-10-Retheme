const cssUrl = /url\(\s*(?:"((?:\\.|[^"\\])*)"|'((?:\\.|[^'\\])*)'|([^)\s]*))\s*\)/gi

export function snapshotAsset(value: string, base: string): string | undefined {
  if (value.startsWith('#')) return value
  const url = URL.parse(value, base)
  if (!url || url.username || url.password) return
  if (url.protocol === 'http:' || url.protocol === 'https:' ||
      /^data:(?:image|font)\/[\w.+-]+[;,]/i.test(value)) return url.href
}

export function resolveSnapshotCss(css: string, base: string): string {
  return css.replace(cssUrl, (_match, double: string | undefined, single: string | undefined, bare: string | undefined) => {
    const value = (double ?? single ?? bare ?? '').replace(/\\([a-f\d]{1,6}\s?|.)/gi, (_escape, code: string) => {
      if (!/^[a-f\d]{1,6}\s?$/i.test(code)) return code
      const point = Number.parseInt(code, 16)
      return String.fromCodePoint(point > 0 && point <= 0x10ffff ? point : 0xfffd)
    })
    const url = snapshotAsset(value, base) ?? 'about:blank'
    return `url("${url.replace(/["\\\r\n\f]/g, (character) => `\\${character.charCodeAt(0).toString(16)} `)}")`
  })
}

export function readSnapshotSheet(sheet: CSSStyleSheet, base: string, origin: string, depth = 0): string | null {
  const href = sheet.href ?? base
  if (depth > 8 || (sheet.href && URL.parse(href)?.origin !== origin)) return null
  try {
    return Array.from(sheet.cssRules, (rule) => {
      if (!(rule instanceof CSSImportRule)) return resolveSnapshotCss(rule.cssText, href)
      const imported = rule.styleSheet && readSnapshotSheet(rule.styleSheet, rule.href, origin, depth + 1)
      if (!imported) return ''
      const layered = rule.layerName === null ? imported : `@layer ${rule.layerName}{${imported}}`
      const supported = rule.supportsText ? `@supports (${rule.supportsText}){${layered}}` : layered
      return rule.media.length ? `@media ${rule.media.mediaText}{${supported}}` : supported
    }).join('\n')
  } catch {
    return null
  }
}
