import { useId, useState } from 'react'
import { Icon } from '../components/ui/Icon'
import { Backdrop } from './components/Backdrop'
import { Switch } from '../components/ui/Controls'
import { WorkProgress } from '../components/ui/WorkProgress'
import { CustomCssDrawer } from './components/CustomCssDrawer'
import { Geometry } from './components/Geometry'
import { Palette } from './components/Palette'
import { PresetShareModal } from './components/PresetShareModal'
import { SiteRules } from './components/SiteRules'
import { ThemeShelf } from './components/ThemeShelf'
import { Typography } from './components/Typography'
import type { Studio } from './useStudio'
import './studio.css'

const tabs = ['Palette', 'Typography', 'Geometry', 'Backdrop', 'Site Rules'] as const
type Tab = typeof tabs[number]

export function PopupApp({ studio, hostname, pick, openStudio, configureStudio, targetMessage, connectionMessage, shortcut = 'Alt+T', embedded = false, themeProgress = null }: {
  studio: Studio
  hostname: string
  pick?: (() => void | Promise<void>) | undefined
  openStudio?: (() => Promise<void>) | undefined
  configureStudio?: () => void
  shortcut?: string
  targetMessage?: string | undefined
  connectionMessage?: string | undefined
  embedded?: boolean
  themeProgress?: number | null
}) {
  const [tab, setTab] = useState<Tab>('Palette')
  const [share, setShare] = useState(false)
  const [opening, setOpening] = useState(false)
  const [captureError, setCaptureError] = useState('')
  const id = useId()
  const { state, rule, theme, edit, act, error } = studio
  const siteEnabled = rule?.enabled ?? true
  const Heading = embedded ? 'h2' : 'h1'

  return <section data-chameleon-ui className="ct-studio" aria-label="Theme Studio">
    <header className="ct-header">
      <div className="ct-section-title">
        <div className="ct-brand">{!embedded && <span className="ct-mark"><Icon name="studio" size={20} /></span>}<Heading>Theme Studio</Heading></div>
        <button type="button" className="ct-button ct-quiet" onClick={() => setShare(true)}>Share / Import</button>
      </div>
      {themeProgress !== null ? <WorkProgress label="Applying theme" value={themeProgress} /> :
        opening && <WorkProgress label="Capturing tab" />}
      <div className="ct-section-title ct-site">
        <strong title={hostname || targetMessage}>{hostname || targetMessage || 'No active website'}</strong><kbd>{shortcut}</kbd>
      </div>
      <div className="ct-switches">
        <Switch label={siteEnabled ? 'Active on this site' : 'Site untouched'} checked={siteEnabled && Boolean(hostname)}
          disabled={!hostname} onChange={(enabled) => void act({ type: 'site', hostname, enabled })} />
        <Switch label="Global master" checked={state.globalEnabled}
          onChange={(enabled) => void act({ type: 'global', enabled })} />
      </div>
      {(openStudio || configureStudio) && <div className="ct-action-row ct-studio-actions">
        {openStudio && <button type="button" className="ct-button" disabled={opening} onClick={() => {
          setOpening(true)
          setCaptureError('')
          void openStudio().catch((failure: unknown) => {
            setCaptureError(failure instanceof Error ? failure.message : 'Could not open Full Studio.')
          }).finally(() => setOpening(false))
        }}>{opening ? 'Capturing tab…' : 'Open in Full Studio'}</button>}
        {configureStudio && <button type="button" className="ct-button ct-quiet" onClick={configureStudio}>Studio settings</button>}
      </div>}
      {captureError && <p role="alert" className="ct-error">{captureError}</p>}
      {connectionMessage && <p role="status" className="ct-meta">{connectionMessage}</p>}
      {error && <p role="status" className="ct-error">{error}</p>}
    </header>
    <div className="ct-body">
      <ThemeShelf studio={studio} hostname={hostname} initiallyOpen={embedded} />
      <div className="ct-tabs" role="tablist" aria-label="Theme settings" onKeyDown={(event) => {
        const index = tabs.indexOf(tab)
        const next = event.key === 'ArrowRight' ? tabs[(index + 1) % tabs.length] :
          event.key === 'ArrowLeft' ? tabs[(index + tabs.length - 1) % tabs.length] :
          event.key === 'Home' ? tabs[0] : event.key === 'End' ? tabs[tabs.length - 1] : undefined
        if (!next) return
        event.preventDefault()
        setTab(next)
        event.currentTarget.querySelectorAll('button')[tabs.indexOf(next)]?.focus()
      }}>
        {tabs.map((item, index) => <button key={item} type="button" id={`${id}-tab-${index}`} role="tab"
          aria-selected={tab === item} aria-controls={`${id}-panel`} tabIndex={tab === item ? 0 : -1}
          onClick={() => setTab(item)}>{item}</button>)}
      </div>
      <div id={`${id}-panel`} role="tabpanel" tabIndex={0} aria-labelledby={`${id}-tab-${tabs.indexOf(tab)}`} className="ct-tabpanel">
        {tab === 'Site Rules' ? <SiteRules studio={studio} hostname={hostname} pick={pick} /> :
          <fieldset disabled={!hostname}>
            {tab === 'Palette' && <Palette key={theme.id} theme={theme} edit={edit} />}
            {tab === 'Typography' && <Typography theme={theme} edit={edit} />}
            {tab === 'Geometry' && <Geometry theme={theme} edit={edit} />}
            {tab === 'Backdrop' && <Backdrop key={JSON.stringify([hostname, theme.id])} theme={theme} edit={edit} />}
          </fieldset>}
      </div>
      <fieldset disabled={!hostname}>
        <CustomCssDrawer theme={theme} edit={edit} />
      </fieldset>
    </div>
    <footer className="ct-footer"><span><i data-active={studio.active && Boolean(hostname)} />{studio.active && hostname ? 'Live preview' : 'Theme inactive'}</span><span>{theme.name}</span></footer>
    {share && <PresetShareModal studio={studio} close={() => setShare(false)} />}
  </section>
}
