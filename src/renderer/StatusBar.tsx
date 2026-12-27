import type { StatusEvent } from '../shared/api-types'
import { Icon, TONE_ICON, type Tone } from '../shared/ui/Icon'

const TONE: Record<StatusEvent['level'], Tone> = { info: 'neutral', warn: 'warning', error: 'error' }

/** Holds the latest message only. */
export function StatusBar({ status }: { status: StatusEvent | undefined }) {
  const level = status?.level ?? 'info'
  const tone = TONE[level]
  return (
    <footer className={`statusbar ${level} ${tone}`} role="status">
      <Icon name={TONE_ICON[tone]} />
      {status?.text ?? 'Ready'}
    </footer>
  )
}
