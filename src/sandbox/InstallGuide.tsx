import { Icon } from '../components/ui/Icon'
import { Modal } from '../components/ui/Modal'

export function InstallGuide({ close }: { close: () => void }) {
  return <Modal title="Get Extension (Brave & Chrome)" close={close}>
    <div className="ct-panel play-install">
      <a className="ct-button ct-primary" href="/chameleon-theme.zip" download><Icon name="download" />Download Extension (.zip)</a>
      <ol>
        <li>Download and extract the ZIP to a folder.</li>
        <li>Open <code>brave://extensions</code> in Brave or <code>chrome://extensions</code> in Chrome.</li>
        <li>Turn on <strong>Developer mode</strong>.</li>
        <li>Click <strong>Load unpacked</strong> and select the extracted folder that contains <code>manifest.json</code>.</li>
        <li>Open or reload a website, then open Chameleon Theme from the extensions menu.</li>
      </ol>
    </div>
  </Modal>
}
