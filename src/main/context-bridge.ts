import type { CipherApi, SessionApi } from './tools'

/**
 * `session` and `cipher` as handed to tools. The objects are fixed: a tool keeps the reference it
 * received at registration, and later replacing the implementation (by `password-protection`) changes
 * what those same objects do. Before a replacement they do nothing / pass data through.
 */
export function createContextBridge() {
  let sessionImpl: SessionApi = { hold: () => () => {} }
  let cipherImpl: CipherApi = { encrypt: (_name, data) => data, decrypt: (_name, data) => data }

  const session: SessionApi = { hold: (reason) => sessionImpl.hold(reason) }
  const cipher: CipherApi = {
    encrypt: (name, data) => cipherImpl.encrypt(name, data),
    decrypt: (name, data) => cipherImpl.decrypt(name, data)
  }

  return {
    session,
    cipher,
    setSession(impl: SessionApi) {
      sessionImpl = impl
    },
    setCipher(impl: CipherApi) {
      cipherImpl = impl
    }
  }
}
