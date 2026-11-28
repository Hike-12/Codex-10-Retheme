import { fontFaces, fontStack } from '../../core/fontRegistry'
import type { FontFamilyId } from '../../core/types'
import type { Studio } from '../useStudio'
import { Slider } from '../../components/ui/Controls'

const fonts = [{ id: 'site', family: 'Site Default' }, ...fontFaces, { id: 'editorial', family: 'Editorial Pair' }] as const

export function Typography({ theme, edit }: Pick<Studio, 'theme' | 'edit'>) {
  const type = theme.typography
  function setFont(id: FontFamilyId) {
    edit((before) => ({ ...before, typography: { ...before.typography, fontFamilyId: id } }))
  }
  return <div className="ct-panel"><h2>Typography</h2>
    <fieldset className="ct-fonts">
      <legend className="sr-only">Font family</legend>
      {fonts.map(({ id, family }) => (
        <label key={id} className="ct-font" style={{ fontFamily: fontStack(id === 'editorial' ? 'instrument-serif' : id) }}>
          <input type="radio" name="studio-font" value={id} checked={type.fontFamilyId === id} onChange={() => setFont(id)} />
          <span>{family}</span>
        </label>
      ))}
    </fieldset>
    <div className="ct-stack">
      {([
        ['fontScale', 'Font scale', 0.85, 1.25, 0.01, `${Math.round(type.fontScale * 100)}%`],
        ['lineHeight', 'Line height', 1.2, 2, 0.01, type.lineHeight.toFixed(2)],
        ['letterSpacing', 'Letter spacing', -0.03, 0.08, 0.001, `${type.letterSpacing.toFixed(3)}em`],
      ] as const).map(([key, label, min, max, step, display]) => <Slider key={key} label={label}
        value={type[key]} min={min} max={max} step={step} display={display}
        onChange={(value) => edit((before) => ({ ...before, typography: { ...before.typography, [key]: value } }))} />)}
    </div>
  </div>
}
