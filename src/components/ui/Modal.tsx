import { useEffect, useId, useRef } from 'react'
import type { ReactNode } from 'react'
import { Icon } from './Icon'

export function Modal({ title, close, children }: { title: string; close: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null)
  const titleId = useId()
  useEffect(() => {
    const dialog = ref.current
    dialog?.showModal()
    return () => { dialog?.close() }
  }, [])
  return <dialog ref={ref} className="ct-modal" aria-labelledby={titleId} onCancel={(event) => {
    event.preventDefault()
    close()
  }}>
    <div className="ct-section-title">
      <h2 id={titleId}>{title}</h2>
      <button type="button" className="ct-button ct-close" aria-label="Close dialog" onClick={close}><Icon name="close" /></button>
    </div>
    {children}
  </dialog>
}
