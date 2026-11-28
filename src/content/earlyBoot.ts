import { resolveSiteTheme } from '../core/state'
import { buildThemeCss } from '../core/themeEngine'
import { loadExtensionFonts, resolveExtensionUrl } from '../platform/extensionFonts'
import { themeStorage } from '../platform/storage'
import { rulesId, variablesId, writeThemeStyle } from '../platform/stylesheets'

function documentRoot(): Promise<void> {
  if (document.documentElement) return Promise.resolve()
  return new Promise((resolve) => {
    const observer = new MutationObserver(() => {
      if (!document.documentElement) return
      observer.disconnect()
      resolve()
    })
    observer.observe(document, { childList: true })
  })
}

async function boot(): Promise<void> {
  const [state] = await Promise.all([themeStorage.getState(), documentRoot()])
  const theme = resolveSiteTheme(state, window.location.hostname)
  if (!theme || document.getElementById(rulesId)) return

  writeThemeStyle(document, variablesId, buildThemeCss(theme, resolveExtensionUrl, true))
  loadExtensionFonts(theme.typography.fontFamilyId)
}

void boot().catch(() => {
  // The extension can be reloaded while a page is starting.
})
