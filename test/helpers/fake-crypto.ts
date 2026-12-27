import type { CryptoBackend } from '../../src/main/core/crypto-backend'

/** Reversible scrambling; enough to prove plaintext never reaches the disk. Not real encryption. */
export class FakeCryptoBackend implements CryptoBackend {
  constructor(public available = true) {}
  async isAvailable() {
    return this.available
  }
  async encrypt(plain: Buffer): Promise<Buffer> {
    return Buffer.concat([Buffer.from('FAKE:'), Buffer.from(plain.map((b) => b ^ 0x5a))])
  }
  async decrypt(encrypted: Buffer): Promise<Buffer> {
    return Buffer.from(encrypted.subarray(5).map((b) => b ^ 0x5a))
  }
}
