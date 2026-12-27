import type { StatusEvent } from '../api-types'

/** The optional props the app shell gives a tool page. A page that ignores them keeps working. */
export interface ToolPageProps {
  /** Writes a message to the status bar of the shell. */
  onStatus?: (s: StatusEvent) => void
}
