import { readBridgeReply, readStudioEnvelope, studioBridge } from '../core/bridgeProtocol'
import type { BridgeReply, BridgeRequest } from '../core/bridgeProtocol'
import { isTrustedStudioOrigin, studioOriginKey } from '../core/studioOrigin'
import { themeStorage } from '../platform/storage'

declare global {
  var chameleonStudioBridgeCleanup: (() => void) | undefined
}

const origin = window.location.origin
let allowed = false
let subscribed = false
let configurationChanged = false

function post(id: string | null, payload: BridgeReply): void {
  if (allowed && globalThis.chrome?.runtime?.id) {
    window.postMessage({ namespace: studioBridge, direction: 'extension', id, payload }, origin)
  }
}

async function relay(id: string, request: BridgeRequest): Promise<void> {
  try {
    const raw: unknown = await chrome.runtime.sendMessage({ type: 'STUDIO_BRIDGE_REQUEST', request })
    const reply = readBridgeReply(raw)
    if (!reply) throw new Error('Invalid extension reply.')
    if (reply.type === 'EXTENSION_PONG') subscribed = allowed
    post(id, reply)
  } catch {
    post(id, { type: 'BRIDGE_ERROR', message: 'The extension could not complete this request.' })
  }
}

if (globalThis.chrome?.runtime?.id) {
  try { globalThis.chameleonStudioBridgeCleanup?.() } catch { /* The previous extension context was invalidated. */ }
  const events = new AbortController()
  function configure(changes: Record<string, chrome.storage.StorageChange>, area: string) {
    if (area !== 'local' || !Object.hasOwn(changes, studioOriginKey)) return
    configurationChanged = true
    allowed = isTrustedStudioOrigin(origin, changes[studioOriginKey]?.newValue)
    if (!allowed) subscribed = false
  }
  chrome.storage.onChanged.addListener(configure)
  void chrome.storage.local.get(studioOriginKey).then((settings) => {
    if (!configurationChanged) allowed = isTrustedStudioOrigin(origin, settings[studioOriginKey])
  }).catch(() => {})

  window.addEventListener('message', (event: MessageEvent<unknown>) => {
    if (!allowed || !globalThis.chrome?.runtime?.id || event.source !== window || event.origin !== origin) return
    const envelope = readStudioEnvelope(event.data)
    if (envelope) void relay(envelope.id, envelope.request)
  }, { signal: events.signal })

  const unsubscribe = themeStorage.onStateChanged((state) => {
    if (subscribed) post(null, { type: 'EXTENSION_STATE_PUSH', state })
  })
  globalThis.chameleonStudioBridgeCleanup = () => {
    allowed = false
    subscribed = false
    events.abort()
    chrome.storage.onChanged.removeListener(configure)
    unsubscribe()
  }
}
