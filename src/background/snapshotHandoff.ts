import { readTabSnapshot } from '../core/bridgeProtocol'
import type { TabSnapshot } from '../core/snapshot'
import { record } from '../core/state'

const prefix = 'chameleon-snapshot-'
const lifespan = 120_000
const claiming = new Set<number>()

function key(tabId: number) {
  return `${prefix}${tabId}`
}

async function removeSnapshot(tabId: number): Promise<void> {
  const name = key(tabId)
  await Promise.all([
    chrome.storage.session?.remove(name).catch(() => {}),
    chrome.storage.local.remove(name),
  ])
  await chrome.alarms.clear(name)
}

export async function holdSnapshot(tabId: number, origin: string, token: string, snapshot: TabSnapshot): Promise<void> {
  const name = key(tabId)
  const expiresAt = Date.now() + lifespan
  const value = { [name]: { origin, token, snapshot, expiresAt } }
  await chrome.alarms.create(name, { when: expiresAt })
  try {
    try {
      if (!chrome.storage.session) throw new Error('Session storage unavailable.')
      await chrome.storage.session.set(value)
    } catch {
      await chrome.storage.local.set(value)
    }
  } catch (error) {
    await chrome.alarms.clear(name)
    throw error
  }
}

export async function takeSnapshot(tabId: number, origin: string, token: string, hostname: string): Promise<TabSnapshot | null> {
  if (claiming.has(tabId)) return null
  claiming.add(tabId)
  try {
    const name = key(tabId)
    const session = await chrome.storage.session?.get(name).catch(() => undefined)
    const inSession = session?.[name] !== undefined
    const local = inSession ? undefined : await chrome.storage.local.get(name)
    const raw: unknown = inSession ? session?.[name] : local?.[name]
    if (raw === undefined) return null
    const entry = record(raw)
    const storage = inSession ? chrome.storage.session : chrome.storage.local
    if (typeof entry.expiresAt !== 'number' || entry.expiresAt <= Date.now()) {
      await storage.remove(name)
      await chrome.alarms.clear(name).catch(() => {})
      return null
    }
    if (entry.origin !== origin || entry.token !== token) return null
    const snapshot = readTabSnapshot(entry.snapshot)
    if (!snapshot || snapshot.hostname !== hostname) return null
    await storage.remove(name)
    await chrome.alarms.clear(name).catch(() => {})
    return snapshot
  } finally {
    claiming.delete(tabId)
  }
}

export function registerSnapshotCleanup(): void {
  chrome.alarms.onAlarm.addListener(({ name }) => {
    if (!name.startsWith(prefix)) return
    const tabId = Number(name.slice(prefix.length))
    if (Number.isSafeInteger(tabId)) void removeSnapshot(tabId).catch(() => {})
  })
  chrome.tabs.onRemoved.addListener((tabId) => {
    void removeSnapshot(tabId).catch(() => {})
  })
  chrome.runtime.onStartup.addListener(() => {
    // Fallback entries from an earlier browser session cannot be claimed safely.
    void chrome.storage.local.get(null).then((entries) =>
      chrome.storage.local.remove(Object.keys(entries).filter((name) => name.startsWith(prefix))),
    ).catch(() => {})
  })
}
