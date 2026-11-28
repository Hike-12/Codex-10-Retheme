import { generate, parse as parseCss, walk } from 'css-tree'
import { defaultTreeAdapter as tree, html as htmlNames, parse, serialize } from 'parse5'
import type { DefaultTreeAdapterTypes as Html } from 'parse5'
import { parseSrcset, stringifySrcset } from 'srcset'
import { assertPublicHostname } from './proxyTarget.js'

const htmlNamespace = htmlNames.NS.HTML
const removed = new Set(['base', 'embed', 'fencedframe', 'frame', 'frameset', 'iframe', 'math',
  'noembed', 'noscript', 'object', 'portal', 'script', 'template', 'foreignObject', 'animate', 'set', 'animateMotion', 'animateTransform'])
const urlAttributes = new Set(['href', 'src', 'poster', 'background', 'cite', 'longdesc', 'usemap'])
const removedAttributes = new Set(['action', 'formaction', 'imagesrcset', 'ping', 'srcdoc',
  'target', 'download', 'nonce', 'integrity', 'referrerpolicy', 'autofocus', 'attributionsrc'])

export function previewPolicy(nonce: string): string {
  return [
    "default-src 'none'",
    `script-src 'nonce-${nonce}'`,
    "style-src 'unsafe-inline' https: http:",
    'img-src https: http: data:',
    'font-src https: http: data:',
    'media-src https: http: data:',
    "base-uri 'none'",
    "form-action 'none'",
  ].join('; ')
}

function assetUrl(value: string, base: URL, allowData = true): string | undefined {
  value = value.trim()
  if (!value) return
  if (value.startsWith('#')) return value
  try {
    const url = new URL(value, base)
    if (url.username || url.password) return
    if (url.protocol === 'http:' || url.protocol === 'https:') {
      assertPublicHostname(url.hostname)
      return url.href
    }
    if (allowData && /^data:(?:image|font|audio|video)\//i.test(value)) return url.href
  } catch {
    return
  }
}

function rewriteCss(css: string, base: URL, context: 'stylesheet' | 'declarationList') {
  const ast = parseCss(css, { context, parseCustomProperty: true })
  walk(ast, (node) => {
    if (node.type === 'Url') node.value = assetUrl(node.value, base) ?? 'about:blank'
    if (node.type === 'Atrule' && node.name.toLowerCase() === 'import') {
      const source = node.prelude?.type === 'AtrulePrelude' ? node.prelude.children.first : undefined
      if (source?.type === 'String') source.value = assetUrl(source.value, base, false) ?? 'about:blank'
    }
    if (node.type === 'Function' && /^(?:-webkit-)?image-set$/i.test(node.name)) {
      node.children.forEach((part) => {
        if (part.type === 'String') part.value = assetUrl(part.value, base) ?? 'about:blank'
      })
    }
  })
  return generate(ast)
}

function* elements(document: Html.ParentNode): Generator<Html.Element> {
  const pending = [...document.childNodes].reverse()
  while (pending.length) {
    const node = pending.pop()
    if (!node || !tree.isElementNode(node)) continue
    yield node
    if (node.parentNode) {
      for (let index = node.childNodes.length - 1; index >= 0; index--) {
        const child = node.childNodes[index]
        if (child) pending.push(child)
      }
    }
  }
}

function attr(element: Html.Element, name: string): string | undefined {
  return element.attrs.find((attribute) => attribute.name === name)?.value
}

function cleanElement(element: Html.Element, base: URL): void {
  const tag = element.tagName
  if (removed.has(tag) ||
      (tag === 'meta' && attr(element, 'name')?.toLowerCase() !== 'viewport') ||
      (tag === 'link' && !attr(element, 'rel')?.toLowerCase().split(/\s+/).includes('stylesheet'))) {
    tree.detachNode(element)
    return
  }

  element.attrs = element.attrs.flatMap((attribute) => {
    const { name, value } = attribute
    if (name.startsWith('on') || removedAttributes.has(name) ||
        (tag === 'meta' && !['name', 'content'].includes(name))) return []
    if (urlAttributes.has(name)) {
      const url = assetUrl(value, base, tag !== 'a' && tag !== 'area' && tag !== 'link')
      return url ? [{ ...attribute, value: url }] : []
    }
    if (name === 'srcset') {
      const candidates = parseSrcset(value).flatMap((source) => {
        const url = assetUrl(source.url, base)
        return url ? [{ ...source, url }] : []
      })
      return candidates.length ? [{ ...attribute, value: stringifySrcset(candidates) }] : []
    }
    if (name === 'style') return [{ ...attribute, value: rewriteCss(value, base, 'declarationList') }]
    return [attribute]
  })

  if (tag === 'a' || tag === 'area') {
    element.attrs = element.attrs.filter(({ name }) => name !== 'rel')
    const target = attr(element, 'href')?.startsWith('#') ? '_self' : '_blank'
    element.attrs.push({ name: 'target', value: target }, { name: 'rel', value: 'noopener noreferrer' })
  }
  if (tag === 'style') {
    const css = element.childNodes.map((node) => tree.isTextNode(node) ? node.value : '').join('')
    for (const node of [...element.childNodes]) tree.detachNode(node)
    const rewritten = rewriteCss(css, base, 'stylesheet').replace(/<(?=\/style)/gi, '\\3c ')
    tree.insertText(element, rewritten)
  }
}

export function rewriteProxyHtml(html: string, target: URL, nonce: string): string {
  const document = parse(html)
  let base = target
  for (const element of elements(document)) {
    if (element.tagName !== 'base' || element.namespaceURI !== htmlNamespace) continue
    const href = attr(element, 'href')
    if (href === undefined) continue
    const resolved = assetUrl(href, target, false)
    if (resolved) base = new URL(resolved, target)
    break
  }
  for (const element of elements(document)) cleanElement(element, base)
  const head = [...elements(document)].find((element) => element.tagName === 'head')
  if (!head) throw new Error('The preview document has no head.')

  const trustedHead = [
    tree.createElement('meta', htmlNamespace, [{ name: 'charset', value: 'utf-8' }]),
    tree.createElement('meta', htmlNamespace, [
      { name: 'http-equiv', value: 'Content-Security-Policy' }, { name: 'content', value: previewPolicy(nonce) },
    ]),
    tree.createElement('meta', htmlNamespace, [{ name: 'name', value: 'referrer' }, { name: 'content', value: 'no-referrer' }]),
    tree.createElement('base', htmlNamespace, [{ name: 'target', value: '_blank' }]),
    tree.createElement('script', htmlNamespace, [
      { name: 'src', value: '/preview-bridge.js' }, { name: 'nonce', value: nonce }, { name: 'defer', value: '' },
    ]),
  ]
  const first = head.childNodes[0]
  for (const element of trustedHead) {
    if (first) tree.insertBefore(head, element, first)
    else tree.appendChild(head, element)
  }
  return serialize(document)
}
