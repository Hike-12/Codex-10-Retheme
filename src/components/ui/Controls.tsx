import { useId } from 'react'

export function Slider({ label, value, min, max, step, display, disabled, onChange }: {
  label: string
  value: number
  min: number
  max: number
  step: number
  display: string
  disabled?: boolean
  onChange: (value: number) => void
}) {
  const id = useId()
  return <div className="ct-slider">
    <div><label htmlFor={id}>{label}</label><output htmlFor={id}>{display}</output></div>
    <input id={id} type="range" min={min} max={max} step={step} value={value} disabled={disabled}
      aria-valuetext={display} className="ct-range" onChange={(event) => onChange(event.currentTarget.valueAsNumber)} />
  </div>
}

export function Switch({ label, checked, disabled, onChange }: {
  label: string
  checked: boolean
  disabled?: boolean
  onChange: (checked: boolean) => void
}) {
  return <label className="ct-switch">
    <span>{label}</span>
    <input type="checkbox" role="switch" checked={checked} disabled={disabled}
      onChange={(event) => onChange(event.currentTarget.checked)} />
  </label>
}
