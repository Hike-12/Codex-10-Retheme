import { useEffect, useState } from 'react'
import { Modal } from '../components/ui/Modal'
import { defaultStudioOrigin, readStudioOrigin, studioOriginKey } from '../core/studioOrigin'

export function StudioDestination({ close }: { close: () => void }) {
  const [value, setValue] = useState('')
  const [busy, setBusy] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    let active = true
    void chrome.storage.local.get(studioOriginKey).then((config) => {
      if (active) setValue(readStudioOrigin(config[studioOriginKey]) ?? '')
    }).catch(() => { if (active) setError('Could not read the Studio address.') })
      .finally(() => { if (active) setBusy(false) })
    return () => { active = false }
  }, [])

  async function save() {
    const address = readStudioOrigin(value)
    if (value.trim() && !address) {
      setError('Enter an HTTPS origin or an HTTP loopback origin without a path.')
      return
    }
    setBusy(true)
    try {
      if (address) await chrome.storage.local.set({ [studioOriginKey]: address })
      else await chrome.storage.local.remove(studioOriginKey)
      close()
    } catch {
      setError('Could not save the Studio address.')
      setBusy(false)
    }
  }

  return <Modal title="Full Studio settings" close={close}>
    <form className="ct-panel" onSubmit={(event) => { event.preventDefault(); void save() }}>
      <label className="ct-stack">Studio origin
        <input className="ct-field" type="text" inputMode="url" maxLength={300} disabled={busy}
          placeholder={defaultStudioOrigin} value={value} onChange={(event) => setValue(event.currentTarget.value)} />
      </label>
      <p className="ct-meta">Use an origin you trust with synced settings and snapshots you open there. Leave blank for the default.</p>
      {error && <p className="ct-error" role="alert">{error}</p>}
      <div className="ct-action-row">
        <button type="submit" className="ct-button ct-primary" disabled={busy}>Save Studio address</button>
      </div>
    </form>
  </Modal>
}
