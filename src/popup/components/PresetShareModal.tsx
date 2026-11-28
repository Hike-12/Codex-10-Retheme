import { useState } from 'react'
import { decodeThemePack, encodeThemePack } from '../../core/themePack'
import type { ThemeTokens } from '../../core/types'
import type { Studio } from '../useStudio'
import { Modal } from '../../components/ui/Modal'

export function PresetShareModal({ studio, close }: { studio: Studio; close: () => void }) {
  const { state, theme, act } = studio
  const custom = Object.values(state.themes).filter((item) => !item.isBuiltIn)
  const [value, setValue] = useState('')
  const [exported, setExported] = useState('')
  const [notice, setNotice] = useState('')
  const [selected, setSelected] = useState(theme.id)

  async function copy(themes: ThemeTokens[]) {
    const data = encodeThemePack(themes)
    setExported(data)
    try {
      await navigator.clipboard.writeText(data)
      setNotice('Copied theme JSON.')
    } catch {
      setNotice('Select and copy the JSON below.')
    }
  }

  async function importThemes() {
    try {
      const themes = decodeThemePack(value).map((item) => ({
        ...item, id: crypto.randomUUID(), isBuiltIn: false,
      }))
      if (!await act({ type: 'save', themes })) {
        setNotice('Could not save the theme pack.')
        return
      }
      setNotice(`Imported ${themes.length} ${themes.length === 1 ? 'theme' : 'themes'}.`)
      setValue('')
    } catch (error) {
      setNotice(error instanceof SyntaxError ? 'Paste valid theme JSON.' :
        error instanceof Error ? error.message : 'Could not read the theme pack.')
    }
  }

  return <Modal title="Share Theme Pack" close={close}>
    <div className="ct-panel">
      <label className="ct-stack">Theme to export
        <select className="ct-field" value={selected} onChange={(event) => setSelected(event.currentTarget.value)}>
          {Object.values(state.themes).map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
        </select>
      </label>
      <div className="ct-action-row">
        <button type="button" className="ct-button" onClick={() => {
          const item = selected === theme.id ? theme : state.themes[selected]
          if (item) void copy([item])
        }}>Copy selected theme</button>
        <button type="button" className="ct-button" disabled={!custom.length} onClick={() => void copy(custom)}>Copy custom library</button>
      </div>
      {exported && <textarea className="ct-field" aria-label="Exported theme JSON" value={exported}
        onFocus={(event) => event.currentTarget.select()} readOnly rows={3} />}
      <label className="ct-stack">Import JSON
        <textarea className="ct-field" value={value} rows={4} maxLength={200000}
          placeholder="Paste a theme or theme pack" onChange={(event) => setValue(event.currentTarget.value)} />
      </label>
      <button className="ct-button ct-primary" type="button" disabled={!value.trim()} onClick={() => void importThemes()}>Import themes</button>
      <p aria-live="polite" className="ct-meta">{notice}</p>
    </div>
  </Modal>
}
