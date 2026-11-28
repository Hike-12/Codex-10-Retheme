import { iconPaths, iconStroke } from './iconPaths'
import type { IconName } from './iconPaths'

export function Icon({ name, size = 16 }: { name: IconName; size?: 16 | 20 }) {
  return <svg className="ct-icon" width={size} height={size} viewBox="0 0 24 24"
    fill="none" stroke="currentColor" strokeWidth={iconStroke} strokeLinecap="round" strokeLinejoin="round"
    aria-hidden="true" focusable="false">
    <path d={iconPaths[name]} />
  </svg>
}
