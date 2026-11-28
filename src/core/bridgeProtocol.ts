import { hasSnapshotSize } from './snapshot'
import type { TabSnapshot } from './snapshot'
import { normalizeState, normalizeTheme, record } from './state'
import { readStudioAction } from './studioActions'
import type { StudioAction } from './studioActions'
import { readTheme } from './themePack'
import type { DomainRule, ExtensionState, ThemeTokens } from './types'

export const studioBridge = 'CHAMELEON_STUDIO_BRIDGE'

export type BridgeRequest =
  | { type: 'STUDIO_PING' }
  | { type: 'SYNC_THEME_UPSERT'; theme: ThemeTokens }
  | { type: 'SYNC_THEME_DELETE'; themeId: string }
  | { type: 'SYNC_DOMAIN_RULE'; rule: DomainRule }
  | { type: 'SYNC_STUDIO_ACTION'; action: StudioAction }
  | { type: 'REQUEST_PENDING_SNAPSHOT'; hostname: string; token: string }

export type BridgeReply =
  | { type: 'EXTENSION_PONG'; version: string; state: ExtensionState }
  | { type: 'EXTENSION_STATE_PUSH'; state: ExtensionState }
  | { type: 'PENDING_SNAPSHOT'; snapshot: TabSnapshot }
  | { type: 'BRIDGE_ERROR'; message: string }

const requestFields = {
  STUDIO_PING: [],
  SYNC_THEME_UPSERT: ['theme'],
  SYNC_THEME_DELETE: ['themeId'],
  SYNC_DOMAIN_RULE: ['rule'],
  SYNC_STUDIO_ACTION: ['action'],
  REQUEST_PENDING_SNAPSHOT: ['hostname', 'token'],
} satisfies Record<BridgeRequest['type'], readonly string[]>

function containsOnly(input: Record<string, unknown>, fields: readonly string[]): boolean {
  return Object.keys(input).every((key) => fields.includes(key))
}

export function readBridgeId(input: unknown): input is string {
  return typeof input === 'string' && /^[a-f\d]{8}(?:-[a-f\d]{4}){3}-[a-f\d]{12}$/.test(input)
}

export function readBridgeHost(input: unknown): input is string {
  return typeof input === 'string' && input.length <= 253 &&
    URL.parse(`https://${input}`)?.hostname === input && input.length > 0
}

function readThemeId(input: unknown): input is string {
  return typeof input === 'string' && input.trim() === input && input.length > 0 && input.length <= 120
}

function matchesShape(input: unknown, sample: unknown): boolean {
  if (typeof input !== 'object' || input === null) return input === sample
  if (typeof sample !== 'object' || sample === null || Array.isArray(input)) return false
  return Object.entries(input).every(([key, value]) =>
    Object.hasOwn(sample, key) && matchesShape(value, record(sample)[key]))
}

export function readDomainRule(input: unknown): DomainRule | null {
  const fields = record(input)
  if (!containsOnly(fields, ['hostname', 'themeId', 'overrides', 'hiddenSelectors', 'enabled', 'updatedAt'])) return null
  const { hostname, themeId, overrides, hiddenSelectors, enabled, updatedAt } = fields
  if (!readBridgeHost(hostname) || !readThemeId(themeId) || typeof enabled !== 'boolean' ||
      !Array.isArray(hiddenSelectors) || hiddenSelectors.length > 250 ||
      !hiddenSelectors.every((selector: unknown): selector is string =>
        typeof selector === 'string' && Boolean(selector.trim()) && selector.length <= 1024)) return null
  if (updatedAt !== undefined && (typeof updatedAt !== 'number' || !Number.isSafeInteger(updatedAt) || updatedAt < 0)) return null
  const { name, colors, typography, geometry, filters, wallpaper, surfaceOpacity, customCss } = normalizeTheme(overrides, themeId)
  if (overrides !== undefined && (!overrides || typeof overrides !== 'object' ||
      !matchesShape(overrides, { name, colors, typography, geometry, filters, wallpaper, surfaceOpacity, customCss }))) return null
  return { hostname, themeId, enabled, hiddenSelectors, updatedAt: updatedAt ?? 0,
    ...(overrides !== undefined && { overrides: record(overrides) }) }
}

export function readBridgeRequest(input: unknown): BridgeRequest | null {
  const fields = record(input)
  const { type, theme, themeId, rule, action, hostname, token } = fields
  if (typeof type !== 'string' || !Object.hasOwn(requestFields, type) ||
      !containsOnly(fields, ['type', ...requestFields[type as BridgeRequest['type']]])) return null
  switch (type) {
    case 'STUDIO_PING': return { type }
    case 'SYNC_THEME_UPSERT': {
      const preset = readTheme(theme)
      return preset && !preset.isBuiltIn ? { type, theme: preset } : null
    }
    case 'SYNC_THEME_DELETE': return readThemeId(themeId) ? { type, themeId } : null
    case 'SYNC_DOMAIN_RULE': {
      const domain = readDomainRule(rule)
      return domain ? { type, rule: domain } : null
    }
    case 'SYNC_STUDIO_ACTION': {
      const parsed = readStudioAction(action)
      if (!parsed || ('hostname' in parsed && !readBridgeHost(parsed.hostname)) ||
          ('themeId' in parsed && !readThemeId(parsed.themeId)) ||
          (parsed.type === 'save' && parsed.themes.some((item) => item.isBuiltIn))) return null
      return { type, action: parsed }
    }
    case 'REQUEST_PENDING_SNAPSHOT':
      return readBridgeHost(hostname) && readBridgeId(token) ? { type, hostname, token } : null
    default: return null
  }
}

export function readStudioEnvelope(input: unknown) {
  const fields = record(input)
  if (!containsOnly(fields, ['namespace', 'direction', 'id', 'payload'])) return null
  const { namespace, direction, id, payload } = fields
  if (namespace !== studioBridge || direction !== 'studio' || !readBridgeId(id)) return null
  const request = readBridgeRequest(payload)
  return request ? { id, request } : null
}

export function readTabSnapshot(input: unknown): TabSnapshot | null {
  const { hostname, html } = record(input)
  return readBridgeHost(hostname) && typeof html === 'string' && hasSnapshotSize(html) ? { hostname, html } : null
}

export function readBridgeReply(input: unknown): BridgeReply | null {
  const { type, version, state, snapshot, message } = record(input)
  switch (type) {
    case 'EXTENSION_PONG':
    case 'EXTENSION_STATE_PUSH': {
      if (typeof record(state).globalEnabled !== 'boolean') return null
      const normalized = normalizeState(state)
      if (type === 'EXTENSION_STATE_PUSH') return { type, state: normalized }
      return typeof version === 'string' && /^\d+(?:\.\d+){0,3}$/.test(version)
        ? { type, state: normalized, version } : null
    }
    case 'PENDING_SNAPSHOT': {
      const parsed = readTabSnapshot(snapshot)
      return parsed ? { type, snapshot: parsed } : null
    }
    case 'BRIDGE_ERROR':
      return typeof message === 'string' && message.length <= 240 ? { type, message } : null
    default: return null
  }
}

export function readExtensionEnvelope(input: unknown) {
  const { namespace, direction, id, payload } = record(input)
  if (namespace !== studioBridge || direction !== 'extension' || (id !== null && !readBridgeId(id))) return null
  const reply = readBridgeReply(payload)
  return reply ? { id, reply } : null
}
