import { parseColor } from './luminance'
import { record } from './state'
import { readTheme } from './themePack'
import { readThemeProgress } from './themeProgress'
import { readStudioAction } from './studioActions'
import type { StudioAction } from './studioActions'
import type { PageStatus, ThemeTokens } from './types'

export type PageRequest =
  | { type: 'TOGGLE_SITE_THEME' }
  | { type: 'APPLY_THEME'; themeId?: string; theme?: ThemeTokens }
  | { type: 'START_ELEMENT_PICKER' }
  | { type: 'GET_PAGE_STATUS' }

type WorkerRequest =
  | { type: 'UPDATE_STUDIO'; action: StudioAction }
  | { type: 'TOGGLE_PERSISTED_SITE' }
  | { type: 'PAGE_STATUS_CHANGED'; status: PageStatus }

export type PageReply =
  | { ok: true; status: PageStatus; progress?: number | null }
  | { ok: false; error: string }

export function readPageStatus(input: unknown): PageStatus | null {
  const { active, themeId, name, accent } = record(input)
  if (active === false) return { active }
  return active === true && typeof themeId === 'string' && typeof name === 'string' &&
    typeof accent === 'string' && parseColor(accent)
    ? { active, themeId, name, accent } : null
}

export function readPageRequest(input: unknown): PageRequest | null {
  const { type, themeId, theme } = record(input)
  switch (type) {
    case 'GET_PAGE_STATUS':
    case 'START_ELEMENT_PICKER':
    case 'TOGGLE_SITE_THEME':
      return { type }
    case 'APPLY_THEME':
      if (theme !== undefined) {
        const parsed = readTheme(theme)
        return parsed ? { type, theme: parsed } : null
      }
      if (themeId === undefined) return { type }
      return typeof themeId === 'string' ? { type, themeId } : null
    default:
      return null
  }
}

export function readWorkerRequest(input: unknown): WorkerRequest | null {
  const { type, status: rawStatus, action: rawAction } = record(input)
  if (type === 'UPDATE_STUDIO') {
    const action = readStudioAction(rawAction)
    return action ? { type, action } : null
  }
  if (type === 'TOGGLE_PERSISTED_SITE') return { type }
  if (type !== 'PAGE_STATUS_CHANGED') return null
  const status = readPageStatus(rawStatus)
  return status ? { type, status } : null
}

export function readPageReply(input: unknown): PageReply | null {
  const { ok, status: rawStatus, error, progress } = record(input)
  if (ok === false && typeof error === 'string') return { ok, error }
  const status = readPageStatus(rawStatus)
  if (ok !== true || !status) return null
  const percent = readThemeProgress(progress)
  return percent === undefined ? { ok, status } : { ok, status, progress: percent }
}
