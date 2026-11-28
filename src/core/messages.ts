import { parseColor } from './luminance'
import { record } from './state'
import type { PageStatus } from './types'

type PageRequest =
  | { type: 'TOGGLE_SITE_THEME' }
  | { type: 'APPLY_THEME'; themeId?: string }
  | { type: 'GET_PAGE_STATUS' }

type WorkerRequest =
  | { type: 'TOGGLE_PERSISTED_SITE' }
  | { type: 'PAGE_STATUS_CHANGED'; status: PageStatus }

export type PageReply =
  | { ok: true; status: PageStatus }
  | { ok: false; error: string }

export function readPageStatus(input: unknown): PageStatus | null {
  const { active, themeId, name, accent } = record(input)
  if (active === false) return { active }
  return active === true && typeof themeId === 'string' && typeof name === 'string' &&
    typeof accent === 'string' && parseColor(accent)
    ? { active, themeId, name, accent } : null
}

export function readPageRequest(input: unknown): PageRequest | null {
  const { type, themeId } = record(input)
  switch (type) {
    case 'GET_PAGE_STATUS':
    case 'TOGGLE_SITE_THEME':
      return { type }
    case 'APPLY_THEME':
      if (themeId === undefined) return { type }
      return typeof themeId === 'string' ? { type, themeId } : null
    default:
      return null
  }
}

export function readWorkerRequest(input: unknown): WorkerRequest | null {
  const { type, status: rawStatus } = record(input)
  if (type === 'TOGGLE_PERSISTED_SITE') return { type }
  if (type !== 'PAGE_STATUS_CHANGED') return null
  const status = readPageStatus(rawStatus)
  return status ? { type, status } : null
}

export function readPageReply(input: unknown): PageReply | null {
  const { ok, status: rawStatus, error } = record(input)
  if (ok === false && typeof error === 'string') return { ok, error }
  const status = readPageStatus(rawStatus)
  return ok === true && status ? { ok, status } : null
}
