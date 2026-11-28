# Chameleon Theme

Chameleon Theme is a Manifest V3 extension for Brave and Chrome. Apply a palette and type system to websites you use, or try the same controls in the Vite playground. Both builds use the same theme compiler and DOM engine.

## What you can customize

- Open Theme Studio to apply one of six presets or save your own. Use the site and global switches to control where themes apply.
- Adjust palette, font, spacing, geometry, filters, wallpaper, and surface opacity. The palette generator checks contrast across all three generated surfaces.
- Use **Site Rules** to hide a page element. Press **Esc** to exit the picker. Use **Unhide** to restore an element.
- Use **Share / Import** to exchange themes as JSON. The importer accepts compatible older presets and fills in defaults for newer fields.
- Use the playground to compare original and themed versions of four demo websites. On a host that serves the proxy, you can also preview public websites.

The default shortcut is **Alt+T** for the active site's theme. Chromium shows the assigned shortcut in the popup and lets you change it on the extensions shortcuts page.

## Build and install the unpacked extension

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

## Run the playground

```sh
npm run dev
```

Use the address printed by Vite. Choose a demo, drag the comparison handle, and change a Studio setting. Use the comparison range control to move the same divider with the keyboard. To download the built extension ZIP, build and serve the production output.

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
| `src/popup` and `src/sandbox` | Share Theme Studio components. The sandbox renders before and after frames and uses local storage for its preferences. |
| `api/proxy.ts` | Vercel Function that returns a sanitized public-site snapshot to the sandbox. |
| `dist-ext` and `dist` | Load-unpacked extension and Vite web output. The web output includes the extension ZIP. |

Vercel uses the build command and output directory in `vercel.json`. The four demo previews and ZIP work on static hosting. The public website loader also needs `/api/proxy`, which Vercel builds separately as a function. Vite's dev and preview servers expose that route locally.

Browser system pages and Chrome Web Store pages are restricted. The early stylesheet is seeded before the page body when the browser provides the root at document start. Saved colors apply when extension storage responds, so first-paint timing can vary. Sites may also use inline `!important` styles or closed shadow roots that the automatic paint pass cannot reach. The public website loader previews a sanitized snapshot of HTML and assets. Its isolated frame runs the theme bridge.

## Check a change

```sh
npm test
npx tsc --noEmit
npm run build
npm run build:ext
```

The unit suite covers color parsing, luminance, contrast, CSS generation, protected font families, and theme imports. The extension build also validates the manifest, popup assets, icons, and offline fonts in `dist-ext`.
