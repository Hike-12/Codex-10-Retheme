export const studioOriginKey = 'chameleon-studio-origin'
export const defaultStudioOrigin = 'https://chameleon-theme.vercel.app'

export function readStudioOrigin(value: unknown): string | undefined {
  if (typeof value !== 'string' || value.length > 300) return
  const url = URL.parse(value.trim())
  if (!url || url.username || url.password || url.pathname !== '/' || url.search || url.hash) return
  const loopback = url.hostname === 'localhost' || url.hostname === '127.0.0.1'
  if (url.protocol === 'https:' || (loopback && url.protocol === 'http:')) return url.origin
}

export function isTrustedStudioOrigin(origin: string, configured: unknown): boolean {
  return origin === defaultStudioOrigin || origin === readStudioOrigin(configured) ||
    /^http:\/\/(?:localhost|127\.0\.0\.1):(?:5173|4173)$/.test(origin)
}
