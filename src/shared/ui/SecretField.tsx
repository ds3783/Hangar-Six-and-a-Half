import { useState } from 'react'
import { Icon } from './Icon'
import { PasswordField } from './PasswordField'

/** The fixed text a stored secret shows. It is not derived from the value; the page never learns the value. */
const MASK = '******'

/**
 * One stored secret. Untouched and stored: shows the mask (empty while focused, the mask returns on leaving without an
 * edit). Only an edit of the text touches it. `touched` is the typed text (empty after an edit means remove); undefined
 * means untouched. The caller keeps the text and sends it with its save.
 */
export function SecretField({
  label,
  isSet,
  touched,
  onEdit,
  error,
  noToggle
}: {
  label: string
  isSet: boolean
  touched: string | undefined
  onEdit: (text: string) => void
  error?: string
  noToggle?: boolean
}) {
  const [focused, setFocused] = useState(false)
  const value = touched !== undefined ? touched : isSet && !focused ? MASK : ''
  return (
    <div className="fieldgroup">
      <PasswordField
        label={label}
        autoComplete="new-password"
        noToggle={noToggle}
        value={value}
        onChange={onEdit}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        description={isSet && touched === undefined ? 'Stored. Type to replace.' : undefined}
      />
      {error && (
        <span role="alert" className="ferr">
          <Icon name="err" />
          {error}
        </span>
      )}
    </div>
  )
}
