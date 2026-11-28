export type PageTarget =
  | { kind: 'site'; hostname: string }
  | { kind: 'system' }
  | { kind: 'unavailable' }

export function pageTarget(value: string | undefined): PageTarget {
  if (!value) return { kind: 'unavailable' }
  const url = URL.parse(value)
  if (!url) return { kind: 'unavailable' }
  const store = url.hostname === 'chromewebstore.google.com' ||
    (url.hostname === 'chrome.google.com' && /^\/webstore(?:\/|$)/.test(url.pathname))
  if (store || (url.protocol !== 'http:' && url.protocol !== 'https:')) return { kind: 'system' }
  return { kind: 'site', hostname: url.hostname }
}
