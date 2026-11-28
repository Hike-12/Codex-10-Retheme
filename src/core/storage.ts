import { normalizeState, normalizeTheme, ruleForHost, themeById } from './state'
import type { DomainRule, ExtensionState, ThemeTokens } from './types'

export const storageKey = 'chameleon-theme-state'

export interface StateStorage {
  read(): Promise<unknown>
  write(state: ExtensionState): Promise<void>
  subscribe(listener: (value: unknown) => void): () => void
}

export function createThemeStorage(storage: StateStorage) {
  const getState = async () => normalizeState(await storage.read())
  let pending = Promise.resolve()

  function update(change: (state: ExtensionState) => void): Promise<ExtensionState> {
    const operation = pending.then(async () => {
      const state = await getState()
      change(state)
      const normalized = normalizeState(state)
      await storage.write(normalized)
      return normalized
    })
    pending = operation.then(() => {}, () => {})
    return operation
  }

  return {
    getState,
    saveTheme(theme: ThemeTokens) {
      return update((state) => {
        const id = theme.id.trim()
        if (!id || themeById(state, id)?.isBuiltIn) return
        state.themes = { ...state.themes, [id]: normalizeTheme(theme, id) }
      })
    },
    deleteTheme(id: string) {
      return update((state) => {
        const theme = themeById(state, id)
        if (!theme || theme.isBuiltIn) return
        delete state.themes[id]
        const fallback = normalizeState(null).defaultThemeId
        if (state.defaultThemeId === id) state.defaultThemeId = fallback
        for (const rule of Object.values(state.domainRules)) {
          if (rule.themeId === id) rule.themeId = state.defaultThemeId
        }
      })
    },
    setDomainRule(rule: DomainRule) {
      return update((state) => {
        const hostname = rule.hostname.trim().toLowerCase()
        if (!hostname) return
        state.domainRules = { ...state.domainRules, [hostname]: { ...rule, hostname } }
      })
    },
    toggleDomain(hostname: string) {
      return update((state) => {
        const current = ruleForHost(state, hostname)
        state.domainRules = {
          ...state.domainRules,
          [hostname.toLowerCase()]: {
            hostname,
            themeId: state.defaultThemeId,
            hiddenSelectors: [],
            ...current,
            enabled: !(current?.enabled ?? true),
            updatedAt: Date.now(),
          },
        }
      })
    },
    onStateChanged(listener: (state: ExtensionState) => void) {
      return storage.subscribe((value) => listener(normalizeState(value)))
    },
  }
}
