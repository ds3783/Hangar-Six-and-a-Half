/** Replaceable encryption primitive underneath the secrets service. */
export interface CryptoBackend {
  isAvailable(): Promise<boolean>
  encrypt(plain: Buffer): Promise<Buffer>
  decrypt(encrypted: Buffer): Promise<Buffer>
}

/** The subset of Electron's `safeStorage` this app uses. The deprecated synchronous calls are deliberately not declared. */
export interface SafeStorageLike {
  isAsyncEncryptionAvailable(): Promise<boolean>
  encryptStringAsync(plain: string): Promise<Buffer>
  decryptStringAsync(encrypted: Buffer): Promise<{ result: string; shouldReEncrypt: boolean }>
  getSelectedStorageBackend?(): string
}

/** Must not be empty: an empty string "encrypts" without a key. */
const PROBE = 'probe'

export function safeStorageBackend(safeStorage: SafeStorageLike): CryptoBackend {
  return {
    async isAvailable() {
      try {
        if (!(await safeStorage.isAsyncEncryptionAvailable())) return false
        // On Linux the "basic_text" backend stores data without real encryption.
        if (safeStorage.getSelectedStorageBackend?.() === 'basic_text') return false
        // the check above also answers true when the Keychain refused the key, so a real encryption is tried
        await safeStorage.encryptStringAsync(PROBE)
        return true
      } catch {
        return false
      }
    },
    encrypt: (plain) => safeStorage.encryptStringAsync(plain.toString('base64')),
    // `shouldReEncrypt` is ignored: macOS has one key provider, and reading rewrites nothing
    decrypt: async (encrypted) => Buffer.from((await safeStorage.decryptStringAsync(encrypted)).result, 'base64')
  }
}
