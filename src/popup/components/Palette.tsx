import { useState } from 'react'
import { parseColor } from '../../core/luminance'
import { accentTextFor, colorHex, generatePalette } from '../../core/palette'
import type { ThemeTokens } from '../../core/types'
import type { Studio } from '../useStudio'
import { Slider } from '../../components/ui/Controls'

const fields = [
  ['bg', 'Background'], ['surface', 'Surface / cards'], ['surfaceElevated', 'Elevated surface'],
  ['text', 'Primary text'], ['mutedText', 'Muted text'], ['accent', 'Accent'], ['border', 'Border'],
] as const

function ColorField({ label, color, onChange }: { label: string; color: string; onChange: (color: string) => void }) {
  const [input, setInput] = useState<string>()
  const parsed = parseColor(color)
  const hex = parsed ? colorHex(parsed) : '#000000'
  return <div className="ct-color">
    <span>{label}</span>
    <input aria-label={`${label} color picker`} type="color" value={hex} onChange={(event) => {
      setInput(undefined)
      onChange(event.currentTarget.value)
    }} />
    <input type="text" aria-label={`${label} hex`} value={input ?? hex} maxLength={7} spellCheck={false}
      onChange={(event) => {
        const next = event.currentTarget.value
        setInput(next)
        if (/^#?[0-9a-f]{6}$/i.test(next)) onChange(next.startsWith('#') ? next : '#' + next)
      }}
      onBlur={() => {
        if (input && /^#?[0-9a-f]{3}$/i.test(input)) {
          const color = parseColor(input.startsWith('#') ? input : '#' + input)
          if (color) onChange(colorHex(color))
        }
        setInput(undefined)
      }}
      onKeyDown={(event) => { if (event.key === 'Enter') event.currentTarget.blur() }} />
  </div>
}

export function Palette({ theme, edit }: Pick<Studio, 'theme' | 'edit'>) {
  function setColor(key: keyof ThemeTokens['colors'], color: string) {
    edit((before) => ({
      ...before,
      colors: {
        ...before.colors,
        [key]: color,
        ...(key === 'accent' && { accentText: accentTextFor(color) }),
      },
    }))
  }
  return <div className="ct-panel">
    <div className="ct-section-title"><h2>Palette</h2><button type="button" className="ct-button" onClick={() => {
      edit((before) => ({ ...before, colors: generatePalette(before.colors.bg, before.colors.accent) }))
    }}>Auto-generate</button></div>
    <div className="ct-colors">{fields.map(([key, label]) => <ColorField key={key} label={label}
      color={theme.colors[key]} onChange={(color) => setColor(key, color)} />)}</div>
    <div className="ct-stack">
      {([['contrast', 'Contrast', 80, 130], ['brightness', 'Brightness', 80, 120], ['saturation', 'Saturation', 0, 150]] as const)
        .map(([key, label, min, max]) => <Slider key={key} label={label} value={theme.filters[key]} min={min} max={max}
          step={1} display={`${theme.filters[key]}%`} onChange={(value) => edit((before) => ({
            ...before, filters: { ...before.filters, [key]: value },
          }))} />)}
    </div>
  </div>
}
