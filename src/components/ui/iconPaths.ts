export const iconPaths = {
  studio: 'M3 7h18M3 12h18M3 17h18M8 5v4m8 1v4m-5 1v4',
  close: 'm6 6 12 12M18 6 6 18',
  compare: 'm9 6-6 6 6 6m6-12 6 6-6 6',
  browser: 'M3 5h18v14H3zM3 9h18m-15-2h.01m3 0h.01',
  download: 'M12 3v12m-4-4 4 4 4-4M5 16v4h14v-4',
  target: 'M12 3v4m0 10v4M3 12h4m10 0h4m-4 0a5 5 0 1 1-10 0 5 5 0 0 1 10 0Z',
  info: 'M12 11v5m0-8h.01M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0Z',
  heart: 'M20 6a4.5 4.5 0 0 0-8 2 4.5 4.5 0 0 0-8-2c-3 4 2 9 8 13 6-4 11-9 8-13Z',
  arrow: 'M4 12h15m-6-6 6 6-6 6',
} as const

export type IconName = keyof typeof iconPaths

export const iconStroke = 1.5

export function iconMarkup(name: IconName): string {
  return `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="${iconStroke}" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="${iconPaths[name]}"/></svg>`
}
