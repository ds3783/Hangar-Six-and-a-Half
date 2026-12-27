// A run stopped at download continues with "Retry step" (change `cert-download-parse`). The response shape is not verified
// against Namecheap.
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { beforeAll, describe, expect, it } from 'vitest'
import { parseGetInfo } from '../../src/tools/cert/namecheap'
import { makeHarness, sharedPki, ownerCsr } from '../helpers/cert-harness'

beforeAll(() => {
  sharedPki()
}, 120_000)

const fixture = () => readFileSync(join(process.cwd(), 'test/fixtures/namecheap/getinfo-active.xml'), 'utf8')

describe('download', () => {
  it('the stored failure of an entry without a certificate still names the element (the log redactor leaves it)', async () => {
    const h = await makeHarness()
    h.nc.status = 'ACTIVE'
    const real = h.nc.getInfo.bind(h.nc)
    h.nc.getInfo = async (id, withCertificate) => {
      const info = await real(id, withCertificate)
      if (!withCertificate) return info
      const xml = fixture().replace('{{CERT}}', h.nc.certificatePem).replace(/<CaCertificates>[\s\S]*<\/CaCertificates>/, '<CaCertificates><Certificate Type="INTERMEDIATE"></Certificate></CaCertificates>')
      return parseGetInfo(xml, true)
    }
    await h.wf.startRun(ownerCsr())
    expect((await h.go()).failure?.message).toContain('response lacks element CertificateDetails/Certificates/CaCertificates/Certificate > Certificate (')
  })

  it('a run that failed at download finishes on retry without a second reissue request', async () => {
    const h = await makeHarness()
    h.nc.status = 'ACTIVE'
    let readable = false
    const real = h.nc.getInfo.bind(h.nc)
    h.nc.getInfo = async (id, withCertificate) => {
      const info = await real(id, withCertificate)
      if (!withCertificate) return info
      const xml = fixture().replace('{{CERT}}', h.nc.certificatePem).replace('{{CA1}}', h.nc.intermediates[0]!).replace('{{CA2}}', sharedPki().ca.root.pem)
      return parseGetInfo(readable ? xml : xml.replace(/CaCertificates/g, 'Unknown'), true)
    }
    await h.wf.startRun(ownerCsr())
    let run = await h.go()
    expect(run.failure).toMatchObject({ step: 'download' })
    readable = true
    await h.wf.retryStep(run.id)
    run = await h.go()
    expect(run.state).toBe('DONE')
    expect(h.nc.reissueCalls).toBe(1)
    expect((await h.wf.certificate())?.certificateId).toBe('2002')
  })
})
