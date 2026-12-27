import { useEffect, useRef, type KeyboardEvent, type ReactNode } from 'react'

const FOCUSABLE = 'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'

/**
 * A modal dialog: a scrim and a `div` with role dialog. Focus moves into it on open, Tab stays inside,
 * Escape runs `onDismiss` (never a confirmation), and focus returns to the opener on close. A click on the
 * scrim does nothing. The native dialog element is not used (jsdom has no showModal).
 */
export function Dialog({
  label,
  danger,
  wide,
  onDismiss,
  children
}: {
  label: string
  danger?: boolean
  wide?: boolean
  onDismiss: () => void
  children: ReactNode
}) {
  const box = useRef<HTMLDivElement>(null)
  const dismiss = useRef(onDismiss)
  dismiss.current = onDismiss

  useEffect(() => {
    const opener = document.activeElement as HTMLElement | null
    const first = box.current?.querySelector<HTMLElement>(FOCUSABLE)
    ;(first ?? box.current)?.focus()
    return () => {
      if (opener && opener.isConnected && opener !== document.body && !opener.matches(':disabled')) opener.focus()
      else (document.querySelector('main.content') as HTMLElement | null)?.focus()
    }
  }, [])

  // After every render focus must be inside the dialog. When the content changes (probing to found, or the clicked
  // button is removed by a failed confirmation) focus may be on the box or on the body: move it to the first control,
  // or to the box when there is none.
  useEffect(() => {
    const el = box.current
    if (!el || el.contains(document.activeElement)) {
      if (el && document.activeElement === el) el.querySelector<HTMLElement>(FOCUSABLE)?.focus()
      return
    }
    ;(el.querySelector<HTMLElement>(FOCUSABLE) ?? el).focus()
  })

  function onKeyDown(e: KeyboardEvent) {
    if (e.key === 'Escape') {
      e.stopPropagation()
      dismiss.current()
      return
    }
    if (e.key !== 'Tab' || !box.current) return
    const items = [...box.current.querySelectorAll<HTMLElement>(FOCUSABLE)]
    if (items.length === 0) {
      e.preventDefault()
      box.current.focus()
      return
    }
    const first = items[0] as HTMLElement
    const last = items[items.length - 1] as HTMLElement
    const active = document.activeElement
    if (e.shiftKey && (active === first || active === box.current)) {
      e.preventDefault()
      last.focus()
    } else if (!e.shiftKey && active === last) {
      e.preventDefault()
      first.focus()
    } else if (!box.current.contains(active)) {
      e.preventDefault()
      first.focus()
    }
  }

  return (
    <div className="scrim">
      <div ref={box} role="dialog" aria-modal="true" aria-label={label} tabIndex={-1} className={`dialog${danger ? ' danger' : ''}${wide ? ' wide' : ''}`} onKeyDown={onKeyDown}>
        <h2>{label}</h2>
        {children}
      </div>
    </div>
  )
}
