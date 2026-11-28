import { readExtensionEnvelope, studioBridge } from '../core/bridgeProtocol'
import type { BridgeReply, BridgeRequest } from '../core/bridgeProtocol'
import type { ExtensionState } from '../core/types'

export class BridgeUnavailable extends Error {
  constructor() { super('The extension did not respond.') }
}

export function createBridgeTransport(onPush: (state: ExtensionState) => void) {
  const pending = new Map<string, (reply: BridgeReply | null) => void>()

  function accept(event: MessageEvent<unknown>) {
    if (event.source !== window || event.origin !== window.location.origin) return
    const envelope = readExtensionEnvelope(event.data)
    if (!envelope) return
    const { id, reply } = envelope
    if (id === null) {
      if (reply.type === 'EXTENSION_STATE_PUSH') onPush(reply.state)
    } else {
      pending.get(id)?.(reply)
    }
  }

  return {
    listen() {
      window.addEventListener('message', accept)
      return () => {
        window.removeEventListener('message', accept)
        for (const finish of pending.values()) finish(null)
      }
    },
    request(payload: BridgeRequest, timeout = 5000): Promise<BridgeReply> {
      return new Promise((resolve, reject) => {
        const id = crypto.randomUUID()
        function finish(reply: BridgeReply | null) {
          pending.delete(id)
          window.clearTimeout(timer)
          if (!reply) reject(new BridgeUnavailable())
          else if (reply.type === 'BRIDGE_ERROR') reject(new Error(reply.message))
          else resolve(reply)
        }
        const timer = window.setTimeout(() => finish(null), timeout)
        pending.set(id, finish)
        window.postMessage({ namespace: studioBridge, direction: 'studio', id, payload }, window.location.origin)
      })
    },
  }
}
