import type { BridgeRequest } from '../core/bridgeProtocol'
import type { StudioAction } from '../core/studioActions'
import type { ExtensionState } from '../core/types'
import { themeStorage } from '../platform/storage'
import { BridgeUnavailable, createBridgeTransport } from './bridgeTransport'

type Connection =
  | { kind: 'checking' | 'local' }
  | { kind: 'connected'; version: string; notice?: string }

function requestFor(action: StudioAction): BridgeRequest {
  if (action.type === 'save' && action.themes.length === 1 && action.themes[0]) {
    return { type: 'SYNC_THEME_UPSERT', theme: action.themes[0] }
  }
  if (action.type === 'delete') return { type: 'SYNC_THEME_DELETE', themeId: action.themeId }
  return { type: 'SYNC_STUDIO_ACTION', action }
}

export function createExtensionStudio() {
  let connection: Connection = { kind: 'checking' }
  let remote: ExtensionState | undefined
  let pushCount = 0
  let connectionRevision = 0
  let noticeTimer = 0
  const connections = new Set<() => void>()
  const states = new Set<(state: ExtensionState) => void>()

  function publish(state: ExtensionState) {
    for (const listener of states) listener(state)
  }

  function setConnection(next: Connection) {
    connection = next
    for (const listener of connections) listener()
  }

  async function disconnect() {
    if (!remote) return
    remote = undefined
    const revision = ++connectionRevision
    setConnection({ kind: 'local' })
    const local = await themeStorage.getState().catch(() => undefined)
    if (!remote && connectionRevision === revision && local) publish(local)
  }

  const transport = createBridgeTransport((state) => {
    if (!remote) return
    remote = state
    pushCount++
    publish(state)
  })

  return {
    start() {
      const unlisten = transport.listen()
      const unsubscribe = themeStorage.onStateChanged((state) => { if (!remote) publish(state) })
      let active = true
      let timer = 0
      let attempts = 0

      async function probe() {
        const previousPush = pushCount
        const revision = connectionRevision
        try {
          const reply = await transport.request({ type: 'STUDIO_PING' }, 750)
          if (!active || revision !== connectionRevision || reply.type !== 'EXTENSION_PONG') return
          if (previousPush === pushCount || !remote) {
            remote = reply.state
            publish(remote)
          }
          if (connection.kind !== 'connected' || connection.version !== reply.version) {
            setConnection({ kind: 'connected', version: reply.version })
          }
        } catch {
          if (!active || revision !== connectionRevision) return
          if (remote) await disconnect()
          if (++attempts >= 4 && connection.kind === 'checking') {
            setConnection({ kind: 'local' })
          }
        } finally {
          if (active) timer = window.setTimeout(() => void probe(), connection.kind === 'checking' ? 300 : 12_000)
        }
      }
      void probe()
      return () => {
        active = false
        connectionRevision++
        window.clearTimeout(timer)
        window.clearTimeout(noticeTimer)
        unsubscribe()
        unlisten()
      }
    },
    getConnection: () => connection,
    subscribeConnection(listener: () => void) {
      connections.add(listener)
      return () => { connections.delete(listener) }
    },
    async getState() { return remote ?? await themeStorage.getState() },
    onStateChanged(listener: (state: ExtensionState) => void) {
      states.add(listener)
      return () => { states.delete(listener) }
    },
    async act(action: StudioAction) {
      if (!remote) return themeStorage.act(action)
      const previousPush = pushCount
      const revision = connectionRevision
      const reply = await transport.request(requestFor(action)).catch((error: unknown) => {
        if (revision === connectionRevision && error instanceof BridgeUnavailable) void disconnect()
        throw error
      })
      if (revision !== connectionRevision) throw new BridgeUnavailable()
      if (reply.type !== 'EXTENSION_STATE_PUSH') throw new Error('The extension did not confirm the change.')
      if (previousPush === pushCount) {
        remote = reply.state
        publish(remote)
      }
      const notice = action.type === 'save' ? 'Saved to extension' :
        action.type === 'apply' ? `Applied to ${action.hostname}` :
        action.type === 'delete' || action.type === 'rename' ? 'Synced to extension' : ''
      if (notice && connection.kind === 'connected') {
        const { version } = connection
        setConnection({ kind: 'connected', version, notice })
        window.clearTimeout(noticeTimer)
        noticeTimer = window.setTimeout(() => {
          if (connection.kind === 'connected') setConnection({ kind: 'connected', version: connection.version })
        }, 2500)
      }
      return remote ?? reply.state
    },
    async requestSnapshot(hostname: string, token: string) {
      const reply = await transport.request({ type: 'REQUEST_PENDING_SNAPSHOT', hostname, token })
      if (reply.type !== 'PENDING_SNAPSHOT' || reply.snapshot.hostname !== hostname) {
        throw new Error('The extension did not provide the requested snapshot.')
      }
      return reply.snapshot
    },
  }
}
