import type { FontFamilyId } from './types'

export const fontFaces = [
  { id: 'space-grotesk', family: 'Space Grotesk', weights: [400, 600] },
  { id: 'plus-jakarta-sans', family: 'Plus Jakarta Sans', weights: [400, 600] },
  { id: 'bricolage-grotesque', family: 'Bricolage Grotesque', weights: [400, 600] },
  { id: 'instrument-serif', family: 'Instrument Serif', weights: [400] },
  { id: 'jetbrains-mono', family: 'JetBrains Mono', weights: [400, 600] },
] as const

const protectedFont = /(?:^|[\s,"'])(?:material[ -](?:icons|symbols)|font[ -]*awesome|codicon|octicons?|glyphicons|icomoon|lucide|monospace|ui-monospace)(?=[\s,"'-]|$)/i

export function preservesSiteFont(family: string): boolean {
  return protectedFont.test(family)
}

export function fontPath(id: string, weight: number): string {
  return `fonts/${id}-latin-${weight}-normal.woff2`
}

export function buildFontFaceCss(resolveUrl: (path: string) => string): string {
  return fontFaces.flatMap(({ id, family, weights }) => weights.map((weight) => {
    const url = JSON.stringify(resolveUrl(fontPath(id, weight)))
    return `@font-face{font-family:"Chameleon ${family}";src:url(${url}) format("woff2");font-style:normal;font-weight:${weight};font-display:swap;}`
  })).join('\n')
}

export function fontStack(id: FontFamilyId): string {
  if (id === 'site') return 'inherit'
  if (id === 'editorial') return fontStack('plus-jakarta-sans')
  const face = fontFaces.find((font) => font.id === id)
  const fallback = id === 'instrument-serif' ? 'Georgia, serif'
    : id === 'jetbrains-mono' ? 'ui-monospace, monospace' : 'system-ui, sans-serif'
  return face ? `"Chameleon ${face.family}", ${fallback}` : fallback
}
