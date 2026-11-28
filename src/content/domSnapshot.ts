import { parseSrcset, stringifySrcset } from 'srcset'
import { hasSnapshotSize, maxSnapshotBytes } from '../core/snapshot'
import type { TabSnapshot } from '../core/snapshot'
import { withoutThemeStyles } from '../platform/stylesheets'
import { readSnapshotSheet, resolveSnapshotCss, snapshotAsset } from './snapshotStyles'

const omitted = 'script,meta,base,iframe,frame,frameset,object,embed,portal,fencedframe,template,noscript,foreignObject,animate,animateMotion,animateTransform,set,input[type="hidden"],[data-chameleon-ui],[id^="chameleon-theme-"]'
const assetAttributes = new Set(['src', 'poster', 'background', 'href'])
const computedProperties = [
  'display', 'visibility', 'color', 'background-color', 'border', 'border-radius', 'font-family', 'font-size',
  'font-weight', 'line-height', 'padding', 'margin', 'gap', 'grid-template-columns', 'flex-direction',
  'justify-content', 'align-items', 'text-align', 'white-space',
] as const

function safeStyle(css: string): string {
  return css.replace(/<(?=\/style)/gi, '\\3c ')
}

function captureStyles(clone: Element, source: Element, document: Document): boolean {
  if (!(source instanceof HTMLLinkElement || source instanceof HTMLStyleElement)) return false
  if (source instanceof HTMLLinkElement && !source.relList.contains('stylesheet')) {
    clone.remove()
    return false
  }
  const sheet = source.sheet
  if (!sheet || sheet.disabled) {
    clone.remove()
    return false
  }
  const css = readSnapshotSheet(sheet, document.baseURI, document.location.origin)
  if (css === null) {
    clone.remove()
    return true
  }
  const style = clone.ownerDocument.createElement('style')
  if (sheet.media.length) style.media = sheet.media.mediaText
  style.textContent = safeStyle(css)
  clone.replaceWith(style)
  return false
}

function cleanAttributes(clone: Element, source: Element, base: string): void {
  for (const { name, localName, value } of Array.from(clone.attributes)) {
    if (name.startsWith('on') || name.startsWith('data-chameleon-') ||
        /^data-.*(?:token|secret|password|nonce|credential)/i.test(name) ||
        /^(?:action|formaction|ping|srcdoc|nonce|download|target|autofocus|integrity|attributionsrc|referrerpolicy)$/i.test(name) ||
        ((clone.localName === 'a' || clone.localName === 'area') && localName === 'href' && !value.startsWith('#'))) {
      clone.removeAttribute(name)
    } else if (assetAttributes.has(localName)) {
      const asset = snapshotAsset(value, base)
      if (asset) clone.setAttribute(name, asset)
      else clone.removeAttribute(name)
    } else if (name === 'srcset') {
      const candidates = parseSrcset(value).flatMap((candidate) => {
        const url = snapshotAsset(candidate.url, base)
        return url ? [{ ...candidate, url }] : []
      })
      if (candidates.length) clone.setAttribute(name, stringifySrcset(candidates))
      else clone.removeAttribute(name)
    } else if (name === 'style') {
      clone.setAttribute(name, resolveSnapshotCss(value, base))
    }
  }
  if (source instanceof HTMLInputElement) {
    clone.removeAttribute('value')
    clone.toggleAttribute('checked', source.checked)
  }
  if (source instanceof HTMLTextAreaElement) clone.textContent = ''
  if (source instanceof HTMLOptionElement) clone.toggleAttribute('selected', source.selected)
  if (source instanceof HTMLDetailsElement) clone.toggleAttribute('open', source.open)
  if (source instanceof HTMLImageElement && !clone.hasAttribute('src') && source.currentSrc) {
    const asset = snapshotAsset(source.currentSrc, base)
    if (asset) clone.setAttribute('src', asset)
  }
}

function clonePage(document: Document): string {
  const detached = document.implementation.createHTMLDocument()
  const root = detached.importNode(document.documentElement, true)
  const original = [document.documentElement, ...document.documentElement.querySelectorAll('*')]
  const copied = [root, ...root.querySelectorAll('*')]
  let needsComputedStyles = false
  for (const [index, clone] of copied.entries()) {
    const source = original[index]
    if (!source || (clone !== root && !root.contains(clone))) continue
    if (clone.matches(omitted)) clone.remove()
    else if (source instanceof HTMLLinkElement || source instanceof HTMLStyleElement) {
      if (captureStyles(clone, source, document)) needsComputedStyles = true
    } else cleanAttributes(clone, source, document.baseURI)
  }
  for (const sheet of document.adoptedStyleSheets) {
    if (sheet.disabled) continue
    const css = readSnapshotSheet(sheet, document.baseURI, document.location.origin)
    const style = detached.createElement('style')
    style.textContent = safeStyle(css ?? '')
    root.querySelector('head')?.append(style)
  }
  if (needsComputedStyles) {
    for (const [index, clone] of copied.slice(0, 1200).entries()) {
      const source = original[index]
      if (!source || !root.contains(clone) || !(clone instanceof HTMLElement) || !document.defaultView) continue
      const computed = document.defaultView.getComputedStyle(source)
      for (const property of computedProperties) {
        if (!clone.style.getPropertyValue(property)) clone.style.setProperty(property, computed.getPropertyValue(property))
      }
    }
  }
  return '<!doctype html>' + root.outerHTML
}

export function captureTabSnapshot(document: Document): TabSnapshot {
  let html = ''
  withoutThemeStyles(document, () => { html = clonePage(document) })
  if (!hasSnapshotSize(html)) throw new Error(`This page exceeds the ${maxSnapshotBytes / 1_000_000} MB snapshot limit.`)
  return { hostname: document.location.hostname, html }
}
