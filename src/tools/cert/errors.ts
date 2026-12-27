/** Typed errors of the cert tool. Messages never carry credentials (callers redact before display). */
export class NamecheapError extends Error {
  constructor(
    public readonly kind: 'API' | 'PARSE' | 'HTTP' | 'NETWORK',
    message: string,
    /** Namecheap error number for kind API. */
    public readonly number?: string
  ) {
    super(message)
    this.name = 'NamecheapError'
  }
}

export class CloudflareError extends Error {
  constructor(
    public readonly kind: 'API' | 'HTTP' | 'NETWORK' | 'CONFLICT' | 'PARSE',
    message: string,
    public readonly code?: number,
    public readonly retryable = false
  ) {
    super(message)
    this.name = 'CloudflareError'
  }
}

export class CertError extends Error {
  constructor(
    public readonly kind: 'CONFIG' | 'VERIFY' | 'RUN' | 'KEY_UNREADABLE' | 'CONFIRMATION' | 'DEPLOY' | 'STALE_CONFIG' | 'STALE_CERTIFICATE',
    message: string
  ) {
    super(message)
    this.name = 'CertError'
  }
}
