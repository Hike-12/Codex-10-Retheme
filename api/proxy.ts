import { randomBytes } from 'node:crypto'
import { fetchProxyPage, maxProxyBytes } from '../src/server/proxyFetch.js'
import { previewPolicy, rewriteProxyHtml } from '../src/server/proxyHtml.js'
import { parseTarget, ProxyError } from '../src/server/proxyTarget.js'

const commonHeaders = { 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' }

function errorResponse(status: number, message: string, headers?: HeadersInit): Response {
  return Response.json({ error: message }, { status, headers: { ...commonHeaders, ...headers } })
}

export default {
  async fetch(request: Request): Promise<Response> {
    if (request.method !== 'GET') return errorResponse(405, 'Use GET to preview a website.', { Allow: 'GET' })
    try {
      const urls = new URL(request.url).searchParams.getAll('url')
      const target = parseTarget(urls.length === 1 ? urls[0] ?? '' : '')
      const page = await fetchProxyPage(target, request.signal)
      const nonce = randomBytes(18).toString('base64')
      const html = rewriteProxyHtml(page.html, page.target, nonce)
      if (Buffer.byteLength(html) > maxProxyBytes) {
        throw new ProxyError(413, 'The rewritten page exceeds the 3 MB preview limit.')
      }
      return new Response(html, { headers: {
        ...commonHeaders,
        'Content-Type': 'text/html; charset=utf-8',
        'Content-Security-Policy': previewPolicy(nonce) +
          "; sandbox allow-scripts allow-popups allow-popups-to-escape-sandbox; frame-ancestors 'self'",
        'Referrer-Policy': 'no-referrer',
        'X-Chameleon-Hostname': page.target.hostname,
      } })
    } catch (error) {
      if (error instanceof ProxyError) return errorResponse(error.status, error.message)
      if (error instanceof Error && error.name === 'TimeoutError') return errorResponse(504, 'The website took too long to respond.')
      return errorResponse(502, 'Could not reach this website. Try another URL or a demo site.')
    }
  },
}
