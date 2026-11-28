import { useEffect, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { builtInThemes, createDefaultState } from '../core/presets'
import { resolveSiteTheme, ruleForHost } from '../core/state'
import { ThemeEngine } from '../platform/domThemeEngine'
import { themeStorage } from '../platform/storage'
import '../ui.css'

const hostname = window.location.hostname

function Sandbox() {
  const [state, setState] = useState(createDefaultState)
  const [error, setError] = useState('')
  const selected = ruleForHost(state, hostname)?.themeId ?? state.defaultThemeId

  useEffect(() => {
    let receivedUpdate = false
    const unsubscribe = themeStorage.onStateChanged((value) => {
      receivedUpdate = true
      setState(value)
    })
    void themeStorage.getState().then((value) => {
      if (!receivedUpdate) setState(value)
    }, () => setError('Could not read saved preferences.'))
    return () => {
      receivedUpdate = true
      unsubscribe()
    }
  }, [])

  useEffect(() => {
    const engine = new ThemeEngine(document, window, (path) => `/${path}`)
    engine.apply(resolveSiteTheme(state, hostname), ruleForHost(state, hostname)?.hiddenSelectors)
    return () => engine.clear()
  }, [state])

  function choose(themeId: string) {
    setError('')
    void themeStorage.setDomainRule({ hostname, themeId, enabled: true, hiddenSelectors: [], updatedAt: Date.now() })
      .catch(() => setError('Could not save the selected theme.'))
  }

  return (
    <>
      <header data-chameleon-ui className="border-b border-zinc-800 bg-zinc-950 text-zinc-100">
        <div className="mx-auto flex max-w-4xl flex-wrap items-center justify-between gap-4 px-6 py-5">
          <h1 className="text-lg font-semibold">Chameleon Theme Sandbox</h1>
          <label className="flex items-center gap-3 text-sm text-zinc-300">
            Theme
            <select value={selected} onChange={(event) => choose(event.currentTarget.value)}
              className="min-h-10 rounded-md border border-zinc-700 bg-zinc-900 px-3 text-zinc-100 focus-visible:outline-2 focus-visible:outline-lime-300">
              {builtInThemes.map(({ id, name }) => <option key={id} value={id}>{name}</option>)}
            </select>
          </label>
          {error && <p role="status" className="w-full text-sm text-zinc-300">{error}</p>}
        </div>
      </header>
      <main className="mx-auto max-w-4xl px-6 py-16">
        <article className="rounded-xl border border-[#d6dce5] bg-[#e4e8ee] p-8 text-[#212936] sm:p-12">
          <h2 className="text-4xl font-semibold">Field notes</h2>
          <p className="mt-5 max-w-prose text-lg text-[#596777]">A sample article for checking body type, heading contrast, and how the palette handles site colors.</p>
          <div className="mt-8 rounded-md border border-[#d6dce5] bg-white p-5">
            <h3 className="text-xl font-semibold">Reading list</h3>
            <p className="mt-2">A card on a raised surface with <a href="#type" className="font-medium text-[#244ebc] underline">a link to the type sample</a>.</p>
          </div>
          <pre id="type" className="mt-6 overflow-auto rounded-md bg-[#252c36] p-4 text-sm text-white"><code>font-family: monospace;</code></pre>
        </article>
      </main>
    </>
  )
}

const root = document.getElementById('root')
if (root) createRoot(root).render(<Sandbox />)
