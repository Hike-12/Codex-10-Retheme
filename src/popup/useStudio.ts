import { useEffect, useRef, useState } from 'react'
import { createDefaultState, defaultTheme } from '../core/presets'
import { normalizeTheme, ruleForHost, themeById } from '../core/state'
import { themeQuotaMessage } from '../core/storage'
import type { StudioAction } from '../core/studioActions'
import type { ThemeTokens } from '../core/types'
import { themeStorage } from '../platform/storage'

export interface StudioAdapter {
  act(action: StudioAction): Promise<unknown>
  storage?: Pick<typeof themeStorage, 'getState' | 'onStateChanged'>
  preview?(theme: ThemeTokens): Promise<unknown>
  pick?(): void | Promise<void>
}

interface SiteDraft {
  hostname: string
  theme: ThemeTokens
}

export function useStudio(hostname: string, adapter: StudioAdapter) {
  const storage = adapter.storage ?? themeStorage
  const [state, setState] = useState(createDefaultState)
  const [draft, setDraft] = useState<SiteDraft>()
  const [previewDraft, setPreviewDraft] = useState<SiteDraft>()
  const [error, setError] = useState('')
  const pending = useRef<ThemeTokens | undefined>(undefined)
  const timer = useRef(0)
  const previewTimer = useRef(0)
  const frame = useRef(0)
  const scope = useRef(0)
  const latest = useRef<ThemeTokens | undefined>(undefined)
  const rule = ruleForHost(state, hostname)
  const base = themeById(state, rule?.themeId ?? state.defaultThemeId) ??
    themeById(state, state.defaultThemeId) ?? defaultTheme
  const stored = rule?.overrides
    ? { ...normalizeTheme(rule.overrides, base.id, base), isBuiltIn: base.isBuiltIn } : base
  const theme = draft?.hostname === hostname && draft.theme.id === base.id ? draft.theme : stored
  const previewTheme = previewDraft?.hostname === hostname && previewDraft.theme.id === base.id
    ? previewDraft.theme : stored

  useEffect(() => {
    let acceptInitial = true
    const unsubscribe = storage.onStateChanged((value) => {
      acceptInitial = false
      setState(value)
    })
    void storage.getState().then((value) => {
      if (acceptInitial) setState(value)
    }, () => setError('Could not read saved themes.'))
    return () => {
      acceptInitial = false
      unsubscribe()
    }
  }, [storage])

  useEffect(() => {
    scope.current++
    latest.current = undefined
    pending.current = undefined
    setDraft(undefined)
    setPreviewDraft(undefined)
    function persistOnExit() {
      const entry = pending.current
      if (entry) {
        pending.current = undefined
        void adapter.act({ type: 'edit', hostname, theme: entry }).catch(() => {})
      }
    }
    addEventListener('pagehide', persistOnExit)
    return () => {
      removeEventListener('pagehide', persistOnExit)
      clearTimeout(timer.current)
      clearTimeout(previewTimer.current)
      cancelAnimationFrame(frame.current)
      frame.current = 0
      scope.current++
      persistOnExit()
    }
  }, [hostname, adapter])

  async function flush() {
    clearTimeout(timer.current)
    const entry = pending.current
    if (!entry) return
    pending.current = undefined
    const origin = scope.current
    try {
      await adapter.act({ type: 'edit', hostname, theme: entry })
      const saved = await storage.getState()
      if (scope.current === origin && latest.current === entry) {
        latest.current = undefined
        setState(saved)
        setDraft(undefined)
        setPreviewDraft(undefined)
      }
    } catch (failure) {
      if (scope.current === origin) {
        if (latest.current === entry) {
          latest.current = undefined
          setDraft(undefined)
          setPreviewDraft(undefined)
        }
        setError(failure instanceof Error && failure.message === themeQuotaMessage
          ? themeQuotaMessage : 'Could not save your changes.')
      }
    }
  }

  function edit(change: (theme: ThemeTokens) => ThemeTokens, previewDelay = 0) {
    if (!hostname) return
    const before = latest.current?.id === theme.id ? latest.current : theme
    const next = change(before)
    latest.current = next
    pending.current = next
    setDraft({ hostname, theme: next })
    clearTimeout(previewTimer.current)
    cancelAnimationFrame(frame.current)
    function publish() {
      if (latest.current !== next) return
      setPreviewDraft({ hostname, theme: next })
      if (adapter.preview) frame.current = requestAnimationFrame(() => {
        if (latest.current === next) void adapter.preview?.(next).catch(() => {})
      })
    }
    if (previewDelay) previewTimer.current = window.setTimeout(publish, previewDelay)
    else publish()
    clearTimeout(timer.current)
    timer.current = window.setTimeout(() => void flush(), 200)
  }

  async function act(action: StudioAction): Promise<boolean> {
    setError('')
    const origin = scope.current
    try {
      await flush()
      await adapter.act(action)
      const saved = await storage.getState()
      if (scope.current === origin) setState(saved)
      return true
    } catch (failure) {
      if (scope.current === origin) setError(failure instanceof Error && failure.message === themeQuotaMessage
        ? themeQuotaMessage : 'Could not update the theme. Try again.')
      return false
    }
  }

  const siteEnabled = Boolean(hostname) && rule?.enabled === true
  return { state, rule, theme, previewTheme, edit, act, error, siteEnabled, active: state.globalEnabled && siteEnabled }
}

export type Studio = ReturnType<typeof useStudio>
