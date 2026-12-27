import { describe, expect, it, vi } from 'vitest'
import { createContextBridge } from '../src/main/context-bridge'

describe('context bridge', () => {
  it('does nothing and passes data through before an implementation is plugged in', () => {
    const b = createContextBridge()
    const release = b.session.hold('x')
    expect(release).toBeInstanceOf(Function)
    expect(() => release()).not.toThrow()
    const data = Buffer.from('abc')
    expect(b.cipher.encrypt('n', data)).toBe(data)
    expect(b.cipher.decrypt('n', data)).toBe(data)
  })

  it('objects captured before the replacement forward to the implementation plugged in later', () => {
    const b = createContextBridge()
    const capturedSession = b.session // what a tool keeps from registration time
    const capturedCipher = b.cipher
    const release = vi.fn()
    const hold = vi.fn(() => release)
    b.setSession({ hold })
    b.setCipher({ encrypt: (_n, d) => Buffer.from(d.map((x) => x ^ 1)), decrypt: (_n, d) => Buffer.from(d.map((x) => x ^ 1)) })
    capturedSession.hold('late')()
    expect(hold).toHaveBeenCalledWith('late')
    expect(release).toHaveBeenCalledOnce()
    const enc = capturedCipher.encrypt('n', Buffer.from([2, 4]))
    expect([...enc]).toEqual([3, 5])
    expect([...capturedCipher.decrypt('n', enc)]).toEqual([2, 4])
    expect(b.session).toBe(capturedSession)
    expect(b.cipher).toBe(capturedCipher)
  })
})
