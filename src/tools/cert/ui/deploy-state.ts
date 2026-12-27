// The deployment state of a host, as the Deployment targets tab and the "Deploy certificate" dialog show it.
import type { ConfigView } from './view'

export type DeploymentState = 'not-deployed' | 'needs-correction' | 'needs-confirmation' | 'confirmed'

/** The warnings of one host's deployment settings, by field key. */
export const warningsOf = (view: ConfigView, hostId: string) => Object.entries(view.warnings).filter(([k]) => k.startsWith(`targets.${hostId}.`))

/** Warnings win over a missing confirmation. */
export function deploymentState(view: ConfigView | undefined, hostId: string): DeploymentState {
  if (!view?.config.targets[hostId]) return 'not-deployed'
  if (warningsOf(view, hostId).length > 0) return 'needs-correction'
  return view.targets[hostId]?.confirmed === true ? 'confirmed' : 'needs-confirmation'
}
