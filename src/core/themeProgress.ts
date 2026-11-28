export function themeScanPercent(scanned: number, initialTotal: number): number {
  return Math.min(99, Math.floor(scanned * 100 / Math.max(1, initialTotal)))
}

export function readThemeProgress(value: unknown): number | null | undefined {
  if (value === null) return null
  if (typeof value === 'number' && Number.isInteger(value) && value >= 0 && value < 100) return value
}
