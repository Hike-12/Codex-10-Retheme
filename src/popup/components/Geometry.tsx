import type { ThemeTokens } from '../../core/types'
import type { Studio } from '../useStudio'
import { Slider, Switch } from '../../components/ui/Controls'

export function Geometry({ theme, edit }: Pick<Studio, 'theme' | 'edit'>) {
  const geometry = theme.geometry
  function update(values: Partial<ThemeTokens['geometry']>) {
    edit((before) => ({ ...before, geometry: { ...before.geometry, ...values } }))
  }

  return <div className="ct-panel"><h2>Geometry</h2>
    <Switch label="Site default radius" checked={geometry.borderRadius === null}
      onChange={(enabled) => update({ borderRadius: enabled ? null : 8 })} />
    <Slider label="Border radius" value={geometry.borderRadius ?? 0} min={0} max={24} step={1}
      disabled={geometry.borderRadius === null}
      display={geometry.borderRadius === null ? 'Site default' : `${geometry.borderRadius}px`}
      onChange={(borderRadius) => update({ borderRadius })} />
    <Switch label="Strip heavy box shadows" checked={geometry.stripShadows}
      onChange={(stripShadows) => update({ stripShadows })} />
    <Switch label="Themed custom scrollbars" checked={geometry.customScrollbar}
      onChange={(customScrollbar) => update({ customScrollbar })} />
  </div>
}
