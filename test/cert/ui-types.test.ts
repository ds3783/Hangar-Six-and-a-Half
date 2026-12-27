import { describe, expect, it } from 'vitest'
import type { CertConfig, HostTarget } from '../../src/tools/cert/config'
import type { CertConfig as UiConfig, HostTarget as UiTarget, RunView as UiRunView, CertificateView as UiCertificate } from '../../src/tools/cert/ui/types'
import type { CertificateView, RunView } from '../../src/tools/cert/workflow'

// Compile-time checks: each side must be assignable to the other. `npm run typecheck` fails when they drift.
type Same<A, B> = [A] extends [B] ? ([B] extends [A] ? true : false) : false
const ok: [Same<RunView, UiRunView>, Same<CertConfig, UiConfig>, Same<HostTarget, UiTarget>, Same<CertificateView, UiCertificate>] = [true, true, true, true]

describe('ui types', () => {
  it('mirror the main-process types', () => {
    expect(ok).toEqual([true, true, true, true])
  })
})
