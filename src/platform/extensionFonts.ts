import { fontFaces, fontPath } from '../core/fontRegistry'
import type { FontFamilyId } from '../core/types'

declare global {
  var chameleonLoadedFonts: Set<string> | undefined
}

const requested = globalThis.chameleonLoadedFonts ??= new Set()

export function resolveExtensionUrl(path: string): string {
  return chrome.runtime.getURL(path)
}

export function loadExtensionFonts(id: FontFamilyId): void {
  const families = id === 'editorial' ? ['instrument-serif', 'plus-jakarta-sans'] : [id]
  for (const { id, family, weights } of fontFaces) {
    if (!families.includes(id)) continue
    for (const weight of weights) {
      const path = fontPath(id, weight)
      if (requested.has(path)) continue
      requested.add(path)
      // Byte-backed FontFace does not make a page-controlled font-src request.
      void fetch(resolveExtensionUrl(path))
        .then(async (response) => {
          if (!response.ok) throw new Error(`Could not load ${path}`)
          const face = new FontFace(`Chameleon ${family}`, await response.arrayBuffer(), {
            weight: String(weight), display: 'swap',
          })
          document.fonts.add(await face.load())
        })
        .catch(() => requested.delete(path))
    }
  }
}
