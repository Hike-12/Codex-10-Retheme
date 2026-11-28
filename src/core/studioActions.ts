import { record } from './state'
import { readTheme } from './themePack'
import type { ThemeTokens } from './types'

export type StudioAction =
  | { type: 'global'; enabled: boolean }
  | { type: 'site'; hostname: string; enabled: boolean }
  | { type: 'apply'; hostname: string; themeId: string }
  | { type: 'edit'; hostname: string; theme: ThemeTokens }
  | { type: 'hide' | 'unhide'; hostname: string; selector: string }
  | { type: 'reset'; hostname: string }
  | { type: 'save'; themes: ThemeTokens[] }
  | { type: 'rename'; themeId: string; name: string }
  | { type: 'delete'; themeId: string }

export function readStudioAction(input: unknown): StudioAction | null {
  const { type, enabled, themeId, name, theme, themes, hostname, selector } = record(input)
  if (type === 'global') return typeof enabled === 'boolean' ? { type, enabled } : null
  if (type === 'save') {
    if (!Array.isArray(themes) || !themes.length || themes.length > 100) return null
    const parsed: ThemeTokens[] = []
    for (const value of themes) {
      const item = readTheme(value)
      if (!item) return null
      parsed.push(item)
    }
    return { type, themes: parsed }
  }
  if (type === 'rename' || type === 'delete') {
    if (typeof themeId !== 'string' || !themeId) return null
    if (type === 'delete') return { type, themeId }
    return typeof name === 'string' && name.trim() && name.length <= 80 ? { type, themeId, name } : null
  }
  if (typeof hostname !== 'string' || !hostname || hostname.length > 253 || /[\s/]/.test(hostname)) return null
  switch (type) {
    case 'site':
      return typeof enabled === 'boolean' ? { type, hostname, enabled } : null
    case 'apply':
      return typeof themeId === 'string' && themeId ? { type, hostname, themeId } : null
    case 'edit': {
      const parsed = readTheme(theme)
      return parsed ? { type, hostname, theme: parsed } : null
    }
    case 'hide':
    case 'unhide':
      return typeof selector === 'string' && selector.trim() && selector.length <= 1024
        ? { type, hostname, selector } : null
    case 'reset':
      return { type, hostname }
    default:
      return null
  }
}
