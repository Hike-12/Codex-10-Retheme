import { normalizeState, normalizeTheme, ruleForHost, themeById } from './state'
import type { StudioAction } from './studioActions'
import type { DomainRule, ExtensionState, ThemeTokens } from './types'

export const storageKey = 'chameleon-theme-state'
export const themeQuotaMessage = 'Extension storage is full. Remove a saved wallpaper or theme and try again.'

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

  function removeTheme(state: ExtensionState, id: string): void {
    const theme = themeById(state, id)
    if (!theme || theme.isBuiltIn) return
    delete state.themes[id]
    if (state.defaultThemeId === id) state.defaultThemeId = normalizeState(null).defaultThemeId
    for (const rule of Object.values(state.domainRules)) {
      if (rule.themeId === id) {
        rule.themeId = state.defaultThemeId
        delete rule.overrides
      }
    }
  }

  function act(action: StudioAction) {
    return update((state) => {
      switch (action.type) {
        case 'global':
          state.globalEnabled = action.enabled
          return
        case 'save':
          for (const theme of action.themes) {
            if (!themeById(state, theme.id)?.isBuiltIn) {
              state.themes = { ...state.themes, [theme.id]: normalizeTheme(theme, theme.id) }
            }
          }
          return
        case 'rename': {
          const theme = themeById(state, action.themeId)
          if (theme && !theme.isBuiltIn) theme.name = action.name
          return
        }
        case 'delete':
          removeTheme(state, action.themeId)
          return
      }

      const hostname = action.hostname.toLowerCase()
      if (action.type === 'reset') {
        if (Object.hasOwn(state.domainRules, hostname)) delete state.domainRules[hostname]
        return
      }
      const rule: DomainRule = {
        hostname, themeId: state.defaultThemeId, enabled: true, hiddenSelectors: [],
        ...ruleForHost(state, hostname),
        updatedAt: Date.now(),
      }
      switch (action.type) {
        case 'site':
          rule.enabled = action.enabled
          break
        case 'apply':
          if (!themeById(state, action.themeId)) return
          rule.themeId = action.themeId
          rule.enabled = true
          delete rule.overrides
          break
        case 'edit': {
          if (rule.themeId !== action.theme.id) return
          const { colors, typography, geometry, filters, wallpaper, surfaceOpacity, customCss = '' } = action.theme
          rule.overrides = { colors, typography, geometry, filters, wallpaper, surfaceOpacity, customCss }
          break
        }
        case 'hide':
          rule.hiddenSelectors = [...new Set([...rule.hiddenSelectors, action.selector])]
          break
        case 'unhide':
          rule.hiddenSelectors = rule.hiddenSelectors.filter((selector) => selector !== action.selector)
          break
      }
      state.domainRules = { ...state.domainRules, [hostname]: rule }
    })
  }

  return {
    act,
    getState,
    saveTheme(theme: ThemeTokens) {
      return update((state) => {
        const id = theme.id.trim()
        if (!id || themeById(state, id)?.isBuiltIn) return
        state.themes = { ...state.themes, [id]: normalizeTheme(theme, id) }
      })
    },
    deleteTheme(id: string) {
      return update((state) => removeTheme(state, id))
    },
    setDomainRule(rule: DomainRule) {
      return update((state) => {
        const hostname = rule.hostname.trim().toLowerCase()
        if (!hostname) return
        if (!themeById(state, rule.themeId)) throw new Error('The rule references an unavailable theme.')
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
