import { record } from '../core/state'
import { captureTabSnapshot } from './domSnapshot'

export function registerSnapshotCapture(): void {
  chrome.runtime.onMessage.addListener((message: unknown, sender, respond) => {
    if (record(message).type !== 'CAPTURE_TAB_SNAPSHOT' || sender.id !== chrome.runtime.id ||
        sender.tab || sender.url !== chrome.runtime.getURL('serviceWorker.js')) return false
    try {
      respond({ snapshot: captureTabSnapshot(document) })
    } catch (error) {
      respond({ error: error instanceof Error ? error.message : 'Could not capture this tab.' })
    }
    return false
  })
}
