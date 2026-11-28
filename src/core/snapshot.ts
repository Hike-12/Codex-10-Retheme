export const maxSnapshotBytes = 2_500_000

export interface TabSnapshot {
  hostname: string
  html: string
}

export function hasSnapshotSize(html: string): boolean {
  return html.length > 0 && html.length <= maxSnapshotBytes &&
    new TextEncoder().encode(html).length <= maxSnapshotBytes
}
