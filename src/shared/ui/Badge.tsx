import type { ReactNode } from 'react'
import { Icon, TONE_ICON, type IconName, type Tone } from './Icon'

/** Tone, icon and word. The word is the element's own text. */
export function Badge({ tone, icon, children }: { tone: Tone; icon?: IconName; children: ReactNode }) {
  return (
    <span className={`badge ${tone}`}>
      <Icon name={icon ?? TONE_ICON[tone]} />
      {children}
    </span>
  )
}
