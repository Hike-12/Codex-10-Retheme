import type { ColorRole } from '../core/luminance'
import { record } from '../core/state'
import { paintAttribute, paintOptionsAttribute } from '../core/themeEngine'
import type { PaintRule } from '../core/themeEngine'
import { rulesId, variablesId } from './stylesheets'

export const cachedElementLimit = 6000
export const cachedRuleLimit = 512
const cacheLifetime = 12 * 60 * 60 * 1000
const cacheVersion = 2
const cacheSlots = 8
const wordSize = 0x100000000
const maxPaintKey = 0xFFFFFFFFFFFFF
export const paintCacheKeys = Array.from({ length: cacheSlots }, (_, slot) => `chameleon-paint-cache-${slot}`)
export const paintMediaQueries = ['(prefers-color-scheme: dark)', '(forced-colors: active)',
  '(prefers-contrast: more)', '(prefers-reduced-motion: reduce)']
const textRoles = new Set<ColorRole | 'accent-text'>(['bg', 'surface', 'surface-elevated', 'text', 'muted', 'accent', 'border', 'accent-text'])
const backgroundRoles = new Set<string>([...textRoles].filter((role) => role !== 'accent-text'))

// Keep generated paint metadata in extension storage. Raw URLs, DOM markup and text stay out of the cache.
export function hashPaintKey(value: string, seed = 0x9E377811C9DC5): number {
  let low = seed >>> 0
  let high = Math.floor(seed / wordSize)
  for (let index = 0; index < value.length; index++) {
    const code = value.charCodeAt(index)
    low = Math.imul(low ^ code, 16777619)
    high = Math.imul(high ^ code, 1540483477)
  }
  return (high & 0xFFFFF) * wordSize + (low >>> 0)
}

export type CachedNode = [fingerprint: number, rule: number, context: number]

export interface PaintCacheEntry {
  profile: number
  nodes: CachedNode[]
  rules: PaintRule[]
}

export interface PaintSample {
  paint: PaintRule
  context: number
}

export function paintSamples(entry: PaintCacheEntry): Map<number, PaintSample> {
  return new Map(entry.nodes.map(([key, rule, context]) => [key, { paint: entry.rules[rule - 1] ?? {}, context }]))
}

export function packPaintSamples(profile: number, samples: ReadonlyMap<number, PaintSample>): PaintCacheEntry {
  const nodes: CachedNode[] = []
  const rules: PaintRule[] = []
  const ids = new Map<string, number>()
  for (const [fingerprint, { paint, context }] of samples) {
    const key = JSON.stringify(paint)
    let id = 0
    if (key !== '{}') {
      id = ids.get(key) ?? 0
      if (!id) {
        if (rules.length >= cachedRuleLimit) continue
        id = rules.push(paint)
        ids.set(key, id)
      }
    }
    nodes.push([fingerprint, id, context])
  }
  return { profile, nodes, rules }
}

function readPaintRule(value: unknown): PaintRule | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null
  const { background, backgroundAlpha, layeredSurface, text, borders, font, fontSize, radius, shadow } = record(value)
  if (background !== undefined && (typeof background !== 'string' || !backgroundRoles.has(background))) return null
  if (text !== undefined && (typeof text !== 'string' || !textRoles.has(text as ColorRole | 'accent-text'))) return null
  if (backgroundAlpha !== undefined && (typeof backgroundAlpha !== 'number' || !Number.isFinite(backgroundAlpha) || backgroundAlpha < 0 || backgroundAlpha > 1)) return null
  if (borders !== undefined && (typeof borders !== 'string' || !/^(?:top|right|bottom|left)(?: (?:top|right|bottom|left)){0,3}$/.test(borders))) return null
  if (font !== undefined && font !== 'body' && font !== 'heading') return null
  if (fontSize !== undefined && (typeof fontSize !== 'number' || !Number.isFinite(fontSize) || fontSize < 0)) return null
  const paint: PaintRule = {}
  if (background !== undefined) paint.background = background as ColorRole
  if (backgroundAlpha !== undefined) paint.backgroundAlpha = backgroundAlpha
  if (text !== undefined) paint.text = text as ColorRole | 'accent-text'
  if (font !== undefined) paint.font = font
  if (fontSize !== undefined) paint.fontSize = fontSize
  if (borders !== undefined) paint.borders = borders
  if (radius === true) paint.radius = true
  if (shadow === true) paint.shadow = true
  if (layeredSurface === true) paint.layeredSurface = true
  return paint
}

function boundedInteger(value: unknown, max: number): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value >= 0 && value <= max
}

export function readPaintCache(input: unknown, scope: number, now = Date.now()): PaintCacheEntry | undefined {
  const { version, page, expires, profile, nodes, rules } = record(input)
  if (version !== cacheVersion || page !== scope || typeof expires !== 'number' || !Number.isFinite(expires) || expires <= now || expires > now + cacheLifetime ||
      !boundedInteger(profile, maxPaintKey) || !Array.isArray(nodes) || nodes.length > cachedElementLimit ||
      !Array.isArray(rules) || rules.length > cachedRuleLimit) return
  const validRules: PaintRule[] = []
  for (const rule of rules) {
    const paint = readPaintRule(rule)
    if (!paint) return
    validRules.push(paint)
  }
  const validNodes: CachedNode[] = []
  for (const node of nodes) {
    if (!Array.isArray(node) || node.length !== 3 || !boundedInteger(node[0], maxPaintKey) ||
        !boundedInteger(node[1], validRules.length) || !boundedInteger(node[2], 3)) return
    validNodes.push([node[0], node[1], node[2]])
  }
  return { profile, nodes: validNodes, rules: validRules }
}

export function paintCacheScope(location: Pick<Location, 'origin' | 'pathname' | 'search'>): number {
  return hashPaintKey(location.origin + location.pathname + location.search)
}

export function createExtensionPaintCache(storage: chrome.storage.StorageArea, location: Location) {
  const scope = paintCacheScope(location)
  const key = `chameleon-paint-cache-${scope % cacheSlots}`
  return {
    async load(): Promise<PaintCacheEntry | undefined> {
      const values = await storage.get(key)
      return readPaintCache(values[key], scope)
    },
    async save(entry: PaintCacheEntry): Promise<void> {
      if (paintCacheScope(location) !== scope) return
      await storage.set({ [key]: { ...entry, version: cacheVersion, page: scope, expires: Date.now() + cacheLifetime } })
    },
  }
}

export function paintProfile(document: Document, view: Window & typeof globalThis): number {
  let hash = hashPaintKey(JSON.stringify([view.innerWidth, view.innerHeight, view.devicePixelRatio,
    paintMediaQueries.map((query) => view.matchMedia(query).matches)]))
  for (const sheet of document.styleSheets) {
    const owner = sheet.ownerNode
    if (!(owner instanceof view.Element) || owner.id === variablesId || owner.id === rulesId) continue
    hash = hashPaintKey(JSON.stringify([sheet.href, sheet.media.mediaText, sheet.disabled]), hash)
    if (sheet.href && new URL(sheet.href).origin !== document.location?.origin) continue
    try {
      for (const rule of sheet.cssRules) hash = hashPaintKey(rule.cssText, hash)
    } catch {
      // Redirected cross-origin stylesheets may only expose their URL.
    }
  }
  return hash
}

export function paintFingerprint(element: Element, parent: number | undefined, siblingIndex: number): number {
  let hash = hashPaintKey(`/${element.namespaceURI}:${element.localName}:${siblingIndex}`, parent)
  for (const { name, value } of element.attributes) {
    if (name === paintAttribute || name === paintOptionsAttribute) continue
    hash = hashPaintKey(`|${name}=${value}`, hash)
  }
  return hash
}

export function paintKeys() {
  const ancestors = new WeakMap<Element, number>()
  const positions = new WeakMap<Element, number>()
  function branch(element: Element): number {
    const existing = ancestors.get(element)
    if (existing !== undefined) return existing
    const parent = element.parentElement
    if (parent && !positions.has(element)) {
      let index = 0
      for (const child of parent.children) positions.set(child, index++)
    }
    const key = paintFingerprint(element, parent ? branch(parent) : undefined, positions.get(element) ?? 0)
    ancestors.set(element, key)
    return key
  }
  return (element: Element, context: number, hasText: boolean): number =>
    hashPaintKey(`:${context}:${hasText}:${element.childElementCount}`, branch(element))
}
