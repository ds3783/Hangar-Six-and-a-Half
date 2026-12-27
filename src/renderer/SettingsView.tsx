import type { StatusEvent } from '../shared/api-types'
import { SecurityTab } from './SecurityTab'

export type SettingsTab = 'security'

export function SettingsView({
  tab,
  onTab,
  onStatus
}: {
  tab: SettingsTab
  onTab: (tab: SettingsTab) => void
  onStatus: (s: StatusEvent) => void
}) {
  return (
    <section>
      <h1>Settings</h1>
      <div role="tablist" className="tabs">
        <button role="tab" type="button" className="tab" aria-selected={tab === 'security'} onClick={() => onTab('security')}>
          Security
        </button>
      </div>
      {tab === 'security' && <SecurityTab onStatus={onStatus} />}
    </section>
  )
}
