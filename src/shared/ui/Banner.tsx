import type { ReactNode } from 'react'
import { Icon, TONE_ICON, type Tone } from './Icon'

/**
 * A message box with icon and text. The text is the element's own text so that queries by role and
 * text find it on the element that carries the role.
 */
export function Banner({ tone, role, children }: { tone: Tone; role?: 'alert' | 'status' | 'note'; children: ReactNode }) {
  return (
    <div className={`banner ${tone}`} role={role}>
      <Icon name={TONE_ICON[tone]} />
      {children}
    </div>
  )
}
