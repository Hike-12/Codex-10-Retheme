export function WorkProgress({ label, value }: { label: string; value?: number }) {
  return <div className="ct-work-progress">
    <progress max={100} value={value} aria-label={label} />
    <span aria-hidden={value !== undefined ? true : undefined} role={value === undefined ? 'status' : undefined}>
      {label}{value !== undefined && <> <strong>{value}%</strong></>}
    </span>
  </div>
}
