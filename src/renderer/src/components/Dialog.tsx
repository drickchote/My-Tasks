import { useEffect, useRef, type ReactNode } from 'react'
import type { Confirmation } from '../context'

interface DialogProps {
  title: string
  /** Without it, the dialog can't be dismissed and has to be answered. */
  onClose?: () => void
  children: ReactNode
}

export function Dialog({ title, onClose, children }: DialogProps) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const dialog = ref.current
    dialog?.showModal()
    return () => dialog?.close()
  }, [])
  return (
    <dialog
      ref={ref}
      aria-labelledby="dialog-title"
      onKeyDown={(event) => {
        if (event.key !== 'Escape') return
        event.preventDefault()
        event.stopPropagation()
        onClose?.()
      }}
      onCancel={(event) => event.preventDefault()}
    >
      <h2 id="dialog-title">{title}</h2>
      {children}
    </dialog>
  )
}

interface ConfirmDialogProps {
  confirmation: Confirmation
  onClose: () => void
}

export function ConfirmDialog({ confirmation, onClose }: ConfirmDialogProps) {
  return (
    <Dialog title={confirmation.title} onClose={onClose}>
      <p>{confirmation.body}</p>
      <div className="actions">
        <button type="button" onClick={onClose}>
          Cancel
        </button>
        <button
          type="button"
          className={confirmation.danger ? 'danger solid' : 'primary'}
          onClick={() => {
            onClose()
            confirmation.onConfirm()
          }}
        >
          {confirmation.action}
        </button>
      </div>
    </Dialog>
  )
}
