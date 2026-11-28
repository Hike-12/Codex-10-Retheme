import { createThemeStorage, storageKey, themeQuotaMessage } from '../core/storage'
import type { StateStorage } from '../core/storage'
import { paintCacheKeys } from './paintCache'

function decode(value: string | null): unknown {
  if (value === null) return undefined
  try {
    const parsed: unknown = JSON.parse(value)
    return parsed
  } catch {
    return undefined
  }
}

function webStorage(): StateStorage {
  const listeners = new Set<(value: unknown) => void>()
  return {
    async read() {
      return decode(window.localStorage.getItem(storageKey))
    },
    async write(state) {
      window.localStorage.setItem(storageKey, JSON.stringify(state))
      for (const listener of listeners) listener(state)
    },
    subscribe(listener) {
      listeners.add(listener)
      const onStorage = (event: StorageEvent) => {
        if (event.storageArea === window.localStorage && (event.key === storageKey || event.key === null)) {
          listener(decode(event.newValue))
        }
      }
      window.addEventListener('storage', onStorage)
      return () => {
        listeners.delete(listener)
        window.removeEventListener('storage', onStorage)
      }
    },
  }
}

function extensionStorage(): StateStorage {
  return {
    async read() {
      const result = await chrome.storage.local.get(storageKey)
      const value: unknown = result[storageKey]
      return value
    },
    async write(state) {
      const local = chrome.storage.local
      const bytes = new TextEncoder().encode(storageKey + JSON.stringify(state)).length
      const [used, previous] = await Promise.all([local.getBytesInUse(null), local.getBytesInUse(storageKey)])
      if (used - previous + bytes > local.QUOTA_BYTES) await local.remove(paintCacheKeys)
      try {
        await local.set({ [storageKey]: state })
      } catch (error) {
        if (error instanceof Error && /QUOTA_BYTES/i.test(error.message)) throw new Error(themeQuotaMessage)
        throw error
      }
    },
    subscribe(listener) {
      const onChanged = (changes: Record<string, chrome.storage.StorageChange>, area: string) => {
        const change = changes[storageKey]
        if (area === 'local' && change) listener(change.newValue)
      }
      chrome.storage.onChanged.addListener(onChanged)
      return () => chrome.storage.onChanged.removeListener(onChanged)
    },
  }
}

export const themeStorage = createThemeStorage(
  globalThis.chrome?.runtime?.id && globalThis.chrome?.storage?.local ? extensionStorage() : webStorage(),
)
