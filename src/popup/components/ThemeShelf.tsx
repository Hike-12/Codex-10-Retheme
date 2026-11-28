import { useState } from 'react'
import { fontFaces, fontStack } from '../../core/fontRegistry'
import type { ThemeTokens } from '../../core/types'
import type { Studio } from '../useStudio'

export function ThemeShelf({ studio, hostname, initiallyOpen }: { studio: Studio; hostname: string; initiallyOpen: boolean }) {
  const { state, theme, act } = studio
  const [open, setOpen] = useState(initiallyOpen)
  const [editing, setEditing] = useState<'save' | 'rename' | false>(false)
  const [name, setName] = useState('')
  const [confirmDelete, setConfirmDelete] = useState(false)
  const current = state.themes[theme.id]
  const themes = Object.values(state.themes)

  async function save(source: ThemeTokens, name: string) {
    const item = { ...source, id: crypto.randomUUID(), name: name.trim(), isBuiltIn: false }
    if (await act({ type: 'save', themes: [item] })) {
      if (hostname) await act({ type: 'apply', hostname, themeId: item.id })
      setEditing(false)
    }
  }

  return <details className="ct-library" open={open} onToggle={(event) => setOpen(event.currentTarget.open)}>
    <summary>Themes</summary>
    <div className="ct-shelf">
      {themes.map((item) => {
        const id = item.typography.fontFamilyId
        const font = fontFaces.find((face) => face.id === id)?.family ??
          (id === 'editorial' ? 'Editorial Pair' : 'Site Default')
        return <button className="ct-preset" key={item.id} type="button" disabled={!hostname}
          aria-pressed={theme.id === item.id} title={`Apply ${item.name}`} data-preset-id={item.id}
          onClick={() => {
            setEditing(false)
            setConfirmDelete(false)
            void act({ type: 'apply', hostname, themeId: item.id })
          }}>
          <span className="ct-swatches" aria-hidden="true">
            {[item.colors.bg, item.colors.surface, item.colors.text, item.colors.accent].map((color, index) =>
              <i key={index} style={{ backgroundColor: color }} />)}
          </span>
          <span className="ct-preset-label">
            <strong>{item.name}</strong>
            <span className="ct-font-badge" style={{ fontFamily: fontStack(id) }}>{font}</span>
          </span>
        </button>
      })}
    </div>
    <div className="ct-action-row ct-library-actions">
      <button type="button" className="ct-button ct-quiet" onClick={() => {
        setConfirmDelete(false)
        setName(`${theme.name} copy`.slice(0, 80))
        setEditing('save')
      }}>Save as preset</button>
      <button type="button" className="ct-button ct-quiet" onClick={() => void save(current ?? theme, `${theme.name} copy`.slice(0, 80))}>Duplicate</button>
      {current && !current.isBuiltIn && <>
        <button type="button" className="ct-button ct-quiet" onClick={() => {
          setConfirmDelete(false)
          setName(current.name)
          setEditing('rename')
        }}>Rename</button>
        <button type="button" className="ct-button ct-danger" onClick={() => {
          setEditing(false)
          setConfirmDelete(true)
        }}>Delete</button>
      </>}
    </div>
    {editing && <form className="ct-action-row" onSubmit={(event) => {
      event.preventDefault()
      if (!name.trim()) return
      if (editing === 'rename' && current && !current.isBuiltIn) {
        void act({ type: 'rename', themeId: current.id, name: name.trim() }).then((ok) => { if (ok) setEditing(false) })
      } else void save(theme, name)
    }}>
      <input className="ct-field" aria-label="Theme name" maxLength={80} value={name}
        onChange={(event) => setName(event.currentTarget.value)} required />
      <button type="submit" className="ct-button ct-primary">{editing === 'rename' ? 'Rename theme' : 'Save theme'}</button>
      <button type="button" className="ct-button" onClick={() => setEditing(false)}>Cancel</button>
    </form>}
    {confirmDelete && <div className="ct-action-row">
      <span>Delete {theme.name}?</span>
      <button className="ct-button ct-danger" type="button" onClick={() => {
        void act({ type: 'delete', themeId: theme.id }).then((ok) => { if (ok) setConfirmDelete(false) })
      }}>Confirm delete</button>
      <button className="ct-button" type="button" onClick={() => setConfirmDelete(false)}>Cancel</button>
    </div>}
  </details>
}
