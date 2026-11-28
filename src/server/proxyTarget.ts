import { lookup } from 'node:dns/promises'
import type { LookupAddress } from 'node:dns'
import { isIP } from 'node:net'
import ipaddr from 'ipaddr.js'

export class ProxyError extends Error {
  constructor(readonly status: number, message: string) { super(message) }
}

const globalV6 = ipaddr.IPv6.parseCIDR('2000::/3')

function isPublicAddress(address: string): boolean {
  const ip = ipaddr.parse(address)
  return ip.range() === 'unicast' && (!(ip instanceof ipaddr.IPv6) || ip.match(globalV6))
}

export function assertPublicHostname(value: string): void {
  const hostname = value.replace(/^\[|\]$/g, '').replace(/\.$/, '')
  const family = isIP(hostname)
  if (family ? !isPublicAddress(hostname) :
    !hostname.includes('.') || /(?:^|\.)(?:localhost|local|internal|home\.arpa)$/.test(hostname)) {
    throw new ProxyError(403, 'Only public websites can be previewed.')
  }
}

export function parseTarget(input: string, base?: URL): URL {
  if (!input || input.length > 4096) throw new ProxyError(400, 'Enter a valid website URL.')
  let target: URL
  try {
    target = new URL(input, base)
  } catch {
    throw new ProxyError(400, 'Enter a valid website URL.')
  }
  if ((target.protocol !== 'http:' && target.protocol !== 'https:') || target.username || target.password) {
    throw new ProxyError(400, 'Use a public HTTP or HTTPS URL without credentials.')
  }
  assertPublicHostname(target.hostname)
  target.hash = ''
  return target
}

export async function resolveTarget(
  target: URL,
  resolve: (hostname: string) => Promise<LookupAddress[]> = (hostname) => lookup(hostname, { all: true }),
): Promise<LookupAddress> {
  assertPublicHostname(target.hostname)
  const hostname = target.hostname.replace(/^\[|\]$/g, '').replace(/\.$/, '')
  const family = isIP(hostname)
  const addresses = family ? [{ address: hostname, family }] : await resolve(hostname)
  if (addresses.some(({ address }) => !isPublicAddress(address))) {
    throw new ProxyError(403, 'Only public websites can be previewed.')
  }
  const address = addresses.find(({ family }) => family === 4) ?? addresses[0]
  if (!address) throw new ProxyError(502, 'The website address could not be resolved.')
  return address
}
