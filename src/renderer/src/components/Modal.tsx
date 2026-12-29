import type { ReactNode } from 'react'
import { createPortal } from 'react-dom'

// Rendered outside the panels: a fixed element inside one with a backdrop-filter is positioned and blurred against that panel, not the window.
export function Modal({
  className = '',
  backClassName = '',
  onClose,
  children
}: {
  className?: string
  backClassName?: string
  onClose?: () => void
  children: ReactNode
}): JSX.Element {
  return createPortal(
    <div className={`modal-back ${backClassName}`} onClick={onClose}>
      <div className={`modal glass glass-strong ${className}`} onClick={(event) => event.stopPropagation()}>
        {children}
      </div>
    </div>,
    document.body
  )
}
