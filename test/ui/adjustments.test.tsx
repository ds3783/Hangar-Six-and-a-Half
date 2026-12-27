// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { SettingsView, type SettingsTab } from '../../src/renderer/SettingsView'
import CertPage from '../../src/tools/cert/ui/Page'
import { validConfig } from '../helpers/cert-kit'
import { installHangar } from '../helpers/fake-hangar'

afterEach(cleanup)

const certHandlers = {
  'tool:cert:getRun': () => null,
  'tool:cert:getConfig': () => ({ config: validConfig(), targets: {}, warnings: {}, credentials: { namecheap: { main: { isSet: false } }, cloudflare: { main: { isSet: false } } } }),
  'core:hosts:list': () => []
}

describe('Deployment targets live only in the Certificates Deployment targets tab', () => {
  it('the host list is in the cert Deployment targets tab, not in the Configuration tab, and not in the Settings page', async () => {
    installHangar([], certHandlers)
    render(<CertPage />)
    fireEvent.click(await screen.findByRole('tab', { name: 'Configuration' }))
    await screen.findByRole('heading', { name: 'Certificate' })
    expect(screen.queryByRole('heading', { name: 'Hosts' })).toBeNull()
    fireEvent.click(screen.getByRole('tab', { name: 'Deployment targets' }))
    expect(await screen.findByRole('heading', { name: 'Hosts' })).toBeTruthy()
    cleanup()

    for (const tab of ['security'] as SettingsTab[]) {
      installHangar([], certHandlers)
      render(<SettingsView tab={tab} onTab={() => undefined} onStatus={() => undefined} />)
      await screen.findByRole('heading', { name: 'Settings' })
      await new Promise((r) => setTimeout(r, 20))
      expect(document.body.textContent, tab).not.toContain('Deployment targets')
      expect(document.body.textContent?.toLowerCase(), tab).not.toContain('deployment')
      cleanup()
    }
  })
})

describe('the certificate chain check is gone from the UI', () => {
  it('the Configuration tab has no chain section, text area or button', async () => {
    installHangar([], certHandlers)
    render(<CertPage />)
    fireEvent.click(await screen.findByRole('tab', { name: 'Configuration' }))
    await screen.findByRole('heading', { name: 'Certificate' })
    expect(screen.queryByText(/Check a certificate chain/)).toBeNull()
    expect(screen.queryByLabelText('Certificate chain')).toBeNull()
    expect(screen.queryByRole('button', { name: 'Check chain' })).toBeNull()
    expect(document.body.textContent).not.toMatch(/trusts/)
  })
})
