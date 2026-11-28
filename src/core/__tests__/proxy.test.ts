import assert from 'node:assert/strict'
import { IncomingMessage } from 'node:http'
import { Socket } from 'node:net'
import { test } from 'node:test'
import proxy from '../../../api/proxy'
import { fetchProxyPage } from '../../server/proxyFetch'
import { rewriteProxyHtml } from '../../server/proxyHtml'
import { parseTarget, ProxyError, resolveTarget } from '../../server/proxyTarget'
import { record } from '../state'

const publicPage = 'https://example.com/'
const failure = (status: number) => (error: unknown) => error instanceof ProxyError && error.status === status

function reply(status: number, headers: IncomingMessage['headers'], html = ''): IncomingMessage {
  const response = new IncomingMessage(new Socket())
  response.statusCode = status
  response.headers = headers
  if (html) response.push(Buffer.from(html))
  response.push(null)
  return response
}

test('rejects local targets and mixed DNS answers before opening an upstream socket', async () => {
  for (const address of ['[::1]', '[::ffff:127.0.0.1]', '0.0.0.0', '127.0.0.1', '169.254.169.254',
    '10.0.0.1', '172.31.0.1', '192.168.1.1', 'example.local', 'example.local.']) {
    assert.throws(() => parseTarget(`http://${address}`), failure(403))
    const response = await proxy.fetch(new Request(`https://studio.example.com/api/proxy?${new URLSearchParams({ url: `http://${address}` })}`))
    assert.equal(response.status, 403)
    const body: unknown = await response.json()
    assert.equal(typeof record(body).error, 'string')
  }
  const target = parseTarget(publicPage)
  assert.equal(target.href, publicPage)
  await assert.rejects(resolveTarget(target, async () => [
    { address: '93.184.216.34', family: 4 }, { address: '::1', family: 6 },
  ]), failure(403))
  assert.equal((await resolveTarget(target, async () => [{ address: '93.184.216.34', family: 4 }])).address, '93.184.216.34')
})

test('rejects private redirects and loops without opening blocked hops', async () => {
  const target = parseTarget(publicPage)
  const signal = new AbortController().signal
  let count = 0
  await assert.rejects(fetchProxyPage(target, signal, async () => {
    count++
    return reply(302, { location: 'http://127.0.0.1/' })
  }), failure(403))
  assert.equal(count, 1)
  await assert.rejects(fetchProxyPage(target, signal, async () => {
    count++
    return reply(302, { location: '/' })
  }), /redirected in a loop/)
  assert.equal(count, 2)
})

test('upstream media, downloads, and access errors remain structured', async () => {
  for (const [status, headers, expected] of [
    [200, { 'content-type': 'application/json' }, 415],
    [200, { 'content-type': 'application/octet-stream' }, 415],
    [200, { 'content-type': 'text/html', 'content-disposition': 'Attachment; filename=test.html' }, 415],
    [403, {}, 502], [404, {}, 502],
  ] as const) {
    await assert.rejects(fetchProxyPage(parseTarget(publicPage), new AbortController().signal,
      async () => reply(status, headers)), failure(expected))
  }
})

test('rewrites stylesheet, import, srcset and protocol-relative URLs from the final response', async () => {
  const page = await fetchProxyPage(parseTarget(publicPage), new AbortController().signal, async (url) => {
    if (url.pathname === '/') return reply(302, { location: 'https://www.example.com/guide/start' })
    return reply(200, { 'content-type': 'text/html' },
      '<link rel="alternate stylesheet" href="assets/site.css"><style>@import "../print.css";</style>' +
      '<img src="//cdn.example.com/full.webp" srcset="small.webp 1x, //cdn.example.com/full.webp 2x">' +
      '<img src="http://127.0.0.1/pixel.jpg">')
  })
  const html = rewriteProxyHtml(page.html, page.target, 'test-nonce')
  assert.match(html, /href="https:\/\/www\.example\.com\/guide\/assets\/site\.css"/)
  assert.match(html, /@import\s+"https:\/\/www\.example\.com\/print\.css"/)
  assert.match(html, /srcset="https:\/\/www\.example\.com\/guide\/small\.webp 1x, https:\/\/cdn\.example\.com\/full\.webp 2x"/)
  assert.doesNotMatch(html, /127\.0\.0\.1/)
})
