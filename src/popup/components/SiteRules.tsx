import { useState } from 'react'
import type { Studio } from '../useStudio'

export function SiteRules({ studio, hostname, pick }: {
  studio: Studio
  hostname: string
  pick: (() => void | Promise<void>) | undefined
}) {
  const [error, setError] = useState('')
  const { rule, active, act } = studio
  return <div className="ct-panel">
    <h2>Site Rules</h2>
    <div className="ct-site-summary">
      <span>{hostname || 'No active website'}</span>
      <span className="ct-meta">{rule?.overrides ? 'Custom overrides' : 'Preset defaults'}</span>
    </div>
    <button type="button" className="ct-button ct-primary" disabled={!active || !hostname || !pick}
      onClick={() => {
        setError('')
        void Promise.resolve(pick?.()).catch(() => setError('Could not start the picker. Reload the page and try again.'))
      }}>Pick Element to Hide</button>
    {error && <p role="status" className="ct-error">{error}</p>}
    <h3>Hidden Elements</h3>
    {rule?.hiddenSelectors.length ? <ul className="ct-hidden-list">
      {rule.hiddenSelectors.map((selector) => <li key={selector}>
        <code title={selector}>{selector}</code>
        <button type="button" className="ct-button" aria-label={`Unhide ${selector}`}
          onClick={() => void act({ type: 'unhide', hostname, selector })}>Unhide</button>
      </li>)}
    </ul> : <p className="ct-meta">No elements hidden on this site.</p>}
    <button type="button" className="ct-button" disabled={!rule}
      onClick={() => void act({ type: 'reset', hostname })}>Reset Site to Default</button>
  </div>
}
