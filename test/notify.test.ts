import { describe, expect, it, vi } from 'vitest'
import { NotifyService } from '../src/main/core/notify'

describe('NotifyService', () => {
  it('shows a notification with the given title and body and switches the tray state', () => {
    const deps = { showNotification: vi.fn(), setTrayState: vi.fn() }
    const n = new NotifyService(deps)
    n.notify('Certificate', '29 days left')
    n.setTrayState('warning')
    expect(deps.showNotification).toHaveBeenCalledWith('Certificate', '29 days left')
    expect(deps.setTrayState).toHaveBeenCalledWith('warning')
  })
})
