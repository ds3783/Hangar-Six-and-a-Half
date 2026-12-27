export type TrayState = 'normal' | 'warning'

/** Electron-side effects, injected so tests can replace them. */
export interface NotifyDeps {
  showNotification(title: string, body: string): void
  setTrayState(state: TrayState): void
}

export class NotifyService {
  constructor(private readonly deps: NotifyDeps) {}

  notify(title: string, body: string): void {
    this.deps.showNotification(title, body)
  }

  setTrayState(state: TrayState): void {
    this.deps.setTrayState(state)
  }
}
