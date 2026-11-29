# Chameleon Theme

Chameleon Theme shares the same palette, typography, and paint engine between a Vercel playground and a Manifest V3 extension for Brave and Chrome.

## Vercel Live Studio

Open [Chameleon Theme Live Studio](https://chameleon-theme.vercel.app/) and choose Docs & Technical Blog, Dense SaaS Dashboard, Social & News Feed, or E-Commerce Storefront. Enter a public HTTP or HTTPS URL and select **Fetch & Customize** to preview another website. The proxy renders a sanitized HTML preview with assets resolved from the final URL. Public fetching can be unavailable for sites that require sign-in or decline automated requests.

- Drag the **Original / Themed** comparison handle, or focus the range control and use the arrow keys.
- Open **Backdrop** to choose a URL or upload a local wallpaper, then adjust sizing, veil, blur, and card opacity. Uploads are resized to at most 1,600 pixels on the longest edge and saved as WebP or JPEG. **Reset backdrop** restores the default appearance.
- Open **Custom CSS** to preview selector overrides and use **Share / Import** for portable theme JSON. Older presets receive safe defaults for newer theme fields.

## Brave & Chrome Manifest V3 Extension

Use Node.js 22.12 or later and npm.

```sh
npm ci
npm run build:ext
```

### Brave

1. Open `brave://extensions`.
2. Turn on **Developer mode**.
3. Click **Load unpacked** and select the generated `dist-ext` directory.
4. Reload an open website, then select **Chameleon Theme** in the browser's extensions menu.

### Chrome

1. Open `chrome://extensions`.
2. Turn on **Developer mode**.
3. Click **Load unpacked** and select the generated `dist-ext` directory.
4. Reload an open website, then select **Chameleon Theme** in the browser's extensions menu.

After rebuilding, click **Reload** on the extension's card and refresh the website tab. To install from the playground, download the extension ZIP and extract it. Select the extracted directory that contains `manifest.json`.

### Sync and capture

- **Extension Connected · Live Sync** indicates that Studio is using extension storage. Saves and site-rule changes update the extension, and popup changes appear in Studio. The published Studio and the standard local Vite origins are recognized automatically. Use **Studio settings** in the popup to approve a different origin. Standalone Studio keeps its own local preferences.
- Select **Open in Full Studio** on an active website to capture its DOM and available same-origin styles. Capture works on a signed-in tab that the public proxy cannot fetch. Scripts and form values are removed, and the single-use browser handoff expires after two minutes. Authenticated assets, closed shadow roots, and scripted interactions may be absent from the preview.
- Under **Site Rules**, use the Shadow DOM picker to hide page elements. Press **Esc** to exit the picker or select **Unhide** to restore a hidden element.
- Websites start untouched. Open the extension popup and select **Enable on this site**, pick a preset, or press **Alt+T** to toggle theming for the active site. Your choice is saved per hostname. Brave and Chrome let you change the assignment on their extensions shortcuts page.

## Run the Studio locally

```sh
npm run dev
```

Use the address printed by Vite. Choose a demo, drag the comparison handle, and change a Studio setting. Use the comparison range control to move the same divider with the keyboard. The dev command builds the extension first, so the Install Guide can download the ZIP immediately. The standalone extension build also refreshes both generated ZIP copies in `public/` and `dist/`.

```sh
npm run build
npm run preview
```

## Build architecture

| Entry or directory | Role |
| --- | --- |
| `src/core` | Theme tokens, color and contrast calculations, CSS compilation, storage schema, and JSON import validation. |
| `src/platform/domThemeEngine.ts` | Reads computed colors and applies batched stylesheet rules in the extension and preview. |
| `src/content/earlyBoot.ts` and `src/content/themeInjector.ts` | Start the root stylesheet at document start, then hand it off to the full engine at document end. |
| `src/background/serviceWorker.ts` | Handles extension messages, badge updates, shortcuts, and persisted Studio writes. |
| `src/popup` and `src/sandbox` | Share Theme Studio components. The sandbox renders before and after frames and connects to extension storage when approved. |
| `src/content/studioBridge.ts` and `src/content/domSnapshot.ts` | Relay typed Studio messages and capture a sanitized DOM snapshot for an isolated browser handoff. |
| `api/proxy.ts` | Vercel Function that returns a sanitized public-site snapshot to the sandbox. |
| `dist-ext` and `dist` | Load-unpacked extension and Vite web output. The web output includes the extension ZIP. |

Vercel uses the build command and output directory in `vercel.json`. The four demo previews and ZIP work on static hosting. The public website loader also needs `/api/proxy`, which Vercel builds separately as a function. Vite's dev and preview servers expose that route locally.

Browser system pages and Chrome Web Store pages are restricted. On enabled sites, the extension can apply saved colors before the page body renders. Saved colors apply when extension storage responds, so first-paint timing can vary. Sites may also use inline `!important` styles or closed shadow roots that the automatic paint pass cannot reach. The public website loader previews a sanitized snapshot of HTML and assets. Its isolated frame runs the theme bridge.

## Check a change

```sh
npm test
npx tsc --noEmit
npm run build
npm run build:ext
```

The unit suite covers contrast and paint generation, legacy themes, wallpaper compositing, proxy validation and rewriting, Studio message shapes, and snapshot cleanup. The extension build also validates the manifest, popup assets, icons, and offline fonts in `dist-ext`.
