import { request as httpRequest } from 'node:http'
import type { IncomingMessage } from 'node:http'
import { request as httpsRequest } from 'node:https'
import { Transform, Writable } from 'node:stream'
import { pipeline } from 'node:stream/promises'
import { createBrotliDecompress, createGunzip, createInflate } from 'node:zlib'
import { parseTarget, ProxyError, resolveTarget } from './proxyTarget.js'

export const maxProxyBytes = 3 * 1024 * 1024
const redirectStatus = new Set([301, 302, 303, 307, 308])

function byteLimit(): Transform {
  let total = 0
  return new Transform({
    transform(chunk: Buffer, _encoding, callback) {
      total += chunk.length
      if (total > maxProxyBytes) callback(new ProxyError(413, 'This page exceeds the 3 MB preview limit.'))
      else callback(null, chunk)
    },
  })
}

async function requestPage(target: URL, signal: AbortSignal): Promise<IncomingMessage> {
  const pinned = await resolveTarget(target)
  signal.throwIfAborted()
  const request = target.protocol === 'https:' ? httpsRequest : httpRequest
  return new Promise((resolve, reject) => {
    const req = request(target, {
      agent: false,
      family: pinned.family,
      lookup: (_hostname, _options, callback) => callback(null, pinned.address, pinned.family),
      signal,
      headers: {
        accept: 'text/html,application/xhtml+xml',
        'accept-encoding': 'gzip, br, deflate',
        'user-agent': 'ChameleonThemePreview/1.0',
      },
    }, resolve)
    req.once('error', reject)
    req.end()
  })
}

async function readHtml(response: IncomingMessage, signal: AbortSignal): Promise<string> {
  const type = response.headers['content-type']?.trim() ?? ''
  const encoding = response.headers['content-encoding']?.trim().toLowerCase() ?? 'identity'
  const disposition = response.headers['content-disposition']?.split(';', 1)[0]?.trim().toLowerCase()
  if (!/^(?:text\/html|application\/xhtml\+xml)(?:\s*;|$)/i.test(type) || disposition === 'attachment') {
    response.destroy()
    throw new ProxyError(415, 'This website did not return an HTML page the Studio can preview.')
  }
  if (Number(response.headers['content-length']) > maxProxyBytes) {
    response.destroy()
    throw new ProxyError(413, 'This page exceeds the 3 MB preview limit.')
  }
  const decoders = { gzip: createGunzip, br: createBrotliDecompress, deflate: createInflate }
  const decoder = encoding === 'gzip' || encoding === 'br' || encoding === 'deflate' ? decoders[encoding]() : null
  if (!decoder && encoding !== 'identity') {
    response.destroy()
    throw new ProxyError(415, 'This website uses an unsupported response encoding.')
  }

  const chunks: Buffer[] = []
  const collect = new Writable({ write(chunk: Buffer, _encoding, done) { chunks.push(chunk); done() } })
  if (decoder) await pipeline(response, byteLimit(), decoder, byteLimit(), collect, { signal })
  else await pipeline(response, byteLimit(), collect, { signal })
  const bytes = Buffer.concat(chunks)
  const headerCharset = /charset\s*=\s*["']?([-\w]+)/i.exec(type)?.[1]
  const metaCharset = /<meta\b[^>]*\bcharset\s*=\s*["']?([-\w]+)/i.exec(bytes.toString('latin1', 0, 1024))?.[1]
  try {
    return new TextDecoder(headerCharset ?? metaCharset ?? 'utf-8').decode(bytes)
  } catch {
    return bytes.toString('utf8')
  }
}

async function followRedirects(target: URL, signal: AbortSignal, open: typeof requestPage) {
  const visited = new Set<string>()
  for (let redirects = 0; redirects <= 5; redirects++) {
    if (visited.has(target.href)) throw new ProxyError(502, 'The website redirected in a loop.')
    visited.add(target.href)
    const response = await open(target, signal)
    const status = response.statusCode ?? 502
    if (redirectStatus.has(status) && response.headers.location) {
      response.destroy()
      target = parseTarget(response.headers.location, target)
      continue
    }
    if (status < 200 || status >= 300) {
      response.destroy()
      throw new ProxyError(502, `The website refused the preview (HTTP ${status}).`)
    }
    return { target, html: await readHtml(response, signal) }
  }
  throw new ProxyError(502, 'The website redirected too many times.')
}

export async function fetchProxyPage(target: URL, requestSignal: AbortSignal, open = requestPage) {
  const timeout = AbortSignal.timeout(10_000)
  const signal = AbortSignal.any([timeout, requestSignal])
  signal.throwIfAborted()
  const aborted = onAbort(signal)
  try {
    return await Promise.race([followRedirects(target, signal, open), aborted.promise])
  } finally {
    aborted.dispose()
  }
}

function onAbort(signal: AbortSignal) {
  let rejectOnAbort: () => void
  const promise = new Promise<never>((_resolve, reject) => {
    rejectOnAbort = () => reject(signal.reason)
    signal.addEventListener('abort', rejectOnAbort, { once: true })
  })
  return { promise, dispose: () => signal.removeEventListener('abort', rejectOnAbort) }
}
