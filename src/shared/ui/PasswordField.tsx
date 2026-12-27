import { useEffect, useId, useState } from 'react'
import { Icon } from './Icon'

/** The account name every password form carries, so that a password manager can save the entry. */
export const ACCOUNT_NAME = 'hangar'

/**
 * A hidden account-name input for forms with an application password. It is visually hidden (not display:none,
 * which password managers skip), read-only, not focusable and not announced. Nothing reads its value.
 */
export function HiddenUsername() {
  return <input type="text" name="username" autoComplete="username" value={ACCOUNT_NAME} readOnly tabIndex={-1} aria-hidden="true" className="sr-only" />
}

/**
 * One application password input with a show/hide button. The button is a sibling of the label, so the input keeps
 * the label text as its only accessible name. Hidden by default; it is hidden again whenever the value becomes empty
 * (a successful submit, a cleared field after a wrong unlock) and when the component unmounts (leaving the screen,
 * locking). While text is shown, spell checking and automatic correction are off.
 */
export function PasswordField({
  label,
  value,
  onChange,
  autoComplete,
  disabled,
  description,
  onFocus,
  onBlur,
  noToggle
}: {
  label: string
  value: string
  onChange: (value: string) => void
  autoComplete: 'current-password' | 'new-password'
  disabled?: boolean
  /** Optional help text; it describes the input (aria-describedby). */
  description?: string
  onFocus?: () => void
  onBlur?: () => void
  /** Leaves out the show and hide button, so the typed text is never shown. */
  noToggle?: boolean
}) {
  const [shown, setShown] = useState(false)
  const descId = useId()
  useEffect(() => {
    if (value === '') setShown(false)
  }, [value])
  const visible = shown
  const off = visible ? { spellCheck: false, autoCapitalize: 'off', autoCorrect: 'off' } : {}
  return (
    <>
      <div className={noToggle ? 'pwfield bare' : 'pwfield'}>
        <label className="field">
          <span>{label}</span>
          <input
            type={visible ? 'text' : 'password'}
            autoComplete={autoComplete}
            value={value}
            onChange={(e) => onChange(e.target.value)}
            onFocus={onFocus}
            onBlur={onBlur}
            disabled={disabled}
            aria-describedby={description ? descId : undefined}
            {...off}
          />
        </label>
        {!noToggle && (
          <button type="button" className="pwtoggle" aria-label={visible ? 'Hide password' : 'Show password'} aria-pressed={visible} disabled={disabled} onClick={() => setShown(!visible)}>
            <Icon name={visible ? 'eyeoff' : 'eye'} />
          </button>
        )}
      </div>
      {/* outside .pwfield: the show and hide control is positioned against the input box only */}
      {description && (
        <span id={descId} className="muted">
          {description}
        </span>
      )}
    </>
  )
}
