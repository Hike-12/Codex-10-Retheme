import { useRef } from 'react'
import { maxCustomCss } from '../../core/state'
import type { Studio } from '../useStudio'

const snippet = '/* Override specific selectors */\n'

export function CustomCssDrawer({ theme, edit }: Pick<Studio, 'theme' | 'edit'>) {
  const editor = useRef<HTMLTextAreaElement>(null)
  const css = theme.customCss ?? ''

  function update(customCss: string) {
    edit((current) => ({ ...current, customCss }), 150)
  }

  return <details className="ct-css-drawer">
    <summary>Custom CSS</summary>
    <div className="ct-panel">
      <textarea ref={editor} className="ct-field" rows={6} aria-label="Custom CSS" spellCheck={false}
        maxLength={maxCustomCss} placeholder={snippet.trim()} value={css}
        onChange={(event) => update(event.currentTarget.value)} />
      <button className="ct-button" type="button" disabled={css.length + snippet.length + 1 > maxCustomCss}
        onClick={() => { update(css ? css.trimEnd() + '\n' + snippet : snippet); editor.current?.focus() }}>
        Insert starter comment
      </button>
    </div>
  </details>
}
