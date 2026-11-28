import { useEffect, useRef, useState } from 'react'
import { createDefaultState, defaultTheme } from '../core/presets'
import { normalizeTheme, ruleForHost, themeById } from '../core/state'
import type { StudioAction } from '../core/studioActions'
import type { ThemeTokens } from '../core/types'
import { themeStorage } from '../platform/storage'

export interface StudioAdapter {
  act(action: StudioAction): Promise<unknown>
  preview?(theme: ThemeTokens): Promise<unknown>
  pick?(): void | Promise<void>
}

export function useStudio(hostname: string, adapter: StudioAdapter) {
  const [state, setState] = useState(createDefaultState)
  const [draft, setDraft] = useState<ThemeTokens>()
  const [error, setError] = useState('')
  const pending = useRef<ThemeTokens | undefined>(undefined)
  const timer = useRef(0)
  const frame = useRef(0)
  const latest = useRef<ThemeTokens | undefined>(undefined)
  const rule = ruleForHost(state, hostname)
  const base = themeById(state, rule?.themeId ?? state.defaultThemeId) ??
    themeById(state, state.defaultThemeId) ?? defaultTheme
  const stored = rule?.overrides
    ? { ...normalizeTheme(rule.overrides, base.id, base), isBuiltIn: base.isBuiltIn } : base
  const theme = draft?.id === base.id ? draft : stored

  useEffect(() => {
    let acceptInitial = true
    const unsubscribe = themeStorage.onStateChanged((value) => {
      acceptInitial = false
      setState(value)
    })
    void themeStorage.getState().then((value) => {
      if (acceptInitial) setState(value)
    }, () => setError('Could not read saved themes.'))
    return () => {
      acceptInitial = false
      unsubscribe()
    }
  }, [])

  useEffect(() => {
    latest.current = undefined
    pending.current = undefined
    setDraft(undefined)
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
      cancelAnimationFrame(frame.current)
      persistOnExit()
    }
  }, [hostname, adapter])

  async function flush() {
    clearTimeout(timer.current)
    const entry = pending.current
    if (!entry) return
    pending.current = undefined
    try {
      await adapter.act({ type: 'edit', hostname, theme: entry })
      const saved = await themeStorage.getState()
      if (latest.current === entry) {
        latest.current = undefined
        setState(saved)
        setDraft(undefined)
      }
    } catch {
      setError('Could not save your changes.')
    }
  }

  function edit(change: (theme: ThemeTokens) => ThemeTokens) {
    if (!hostname) return
    const before = latest.current?.id === theme.id ? latest.current : theme
    const next = change(before)
    latest.current = next
    pending.current = next
    setDraft(next)
    if (adapter.preview && !frame.current) {
      frame.current = requestAnimationFrame(() => {
        frame.current = 0
        const entry = latest.current
        if (entry) void adapter.preview?.(entry).catch(() => {})
      })
    }
    clearTimeout(timer.current)
    timer.current = window.setTimeout(() => void flush(), 200)
  }

  async function act(action: StudioAction): Promise<boolean> {
    setError('')
    try {
      await flush()
      await adapter.act(action)
      setState(await themeStorage.getState())
      return true
    } catch {
      setError('Could not update the theme. Try again.')
      return false
    }
  }

  return { state, rule, theme, edit, act, error, active: state.globalEnabled && rule?.enabled !== false }
}

export type Studio = ReturnType<typeof useStudio>
