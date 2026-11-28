import { readBridgeHost, readBridgeId } from '../core/bridgeProtocol'
import { omitSnapshotAttribute, omitSnapshotElement } from '../core/snapshotPolicy'

type SnapshotLaunch = { hostname: string; token: string } | 'missing' | null

export function readSnapshotLaunch(): SnapshotLaunch {
  const url = new URL(window.location.href)
  if (url.searchParams.get('mode') !== 'snapshot') return null
  const hostname = url.searchParams.get('host')
  const token = new URLSearchParams(url.hash.slice(1)).get('snapshot')
  return readBridgeHost(hostname) && readBridgeId(token) ? { hostname, token } : 'missing'
}

export function snapshotPreview(html: string): string {
  const parsed = new DOMParser().parseFromString(html, 'text/html')
  for (const node of parsed.querySelectorAll('*')) {
    if (node !== parsed.documentElement && node !== parsed.head && node !== parsed.body &&
        (node.localName === 'link' ||
          omitSnapshotElement(node.localName, node.id, node.getAttribute('type'), node.hasAttribute('data-chameleon-ui')))) {
      node.remove()
      continue
    }
    for (const { name, localName, value } of Array.from(node.attributes)) {
      if (omitSnapshotAttribute(node.localName, localName, value)) node.removeAttribute(name)
    }
    if (node.localName === 'textarea') node.textContent = ''
  }
  const nonce = crypto.randomUUID()
  const policy = parsed.createElement('meta')
  policy.httpEquiv = 'Content-Security-Policy'
  policy.content = [
    "default-src 'none'",
    `script-src 'nonce-${nonce}'`,
    "style-src 'unsafe-inline'",
    'img-src https: http: data:',
    'font-src https: http: data:',
    'media-src https: http: data:',
    "form-action 'none'",
    "base-uri 'none'",
  ].join('; ')
  const referrer = parsed.createElement('meta')
  referrer.name = 'referrer'
  referrer.content = 'no-referrer'
  const script = parsed.createElement('script')
  script.setAttribute('src', '/preview-bridge.js')
  script.setAttribute('nonce', nonce)
  script.defer = true
  parsed.head.prepend(policy, referrer, script)
  return '<!doctype html>' + parsed.documentElement.outerHTML
}
