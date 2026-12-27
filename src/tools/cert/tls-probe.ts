import { connect } from 'node:tls'
import type { TlsEndpoint } from './adapters/ssh-file'

/**
 * Returns the SHA-256 fingerprint (lower-case hex) of the certificate an endpoint presents. Trust is not evaluated:
 * the point is only to learn which certificate is being served, so it is compared with the new one.
 */
export function probeFingerprint(endpoint: TlsEndpoint, timeoutMs = 10_000): Promise<string> {
  return new Promise((resolve, reject) => {
    const socket = connect({ host: endpoint.address, port: endpoint.port, servername: endpoint.serverName, rejectUnauthorized: false }, () => {
      const cert = socket.getPeerCertificate()
      socket.end()
      if (!cert || !cert.fingerprint256) reject(new Error('the endpoint presented no certificate'))
      else resolve(cert.fingerprint256.replace(/:/g, '').toLowerCase())
    })
    socket.setTimeout(timeoutMs, () => {
      socket.destroy()
      reject(new Error('the TLS handshake timed out'))
    })
    socket.on('error', (e) => reject(new Error(`the TLS handshake failed: ${e.message}`)))
  })
}
