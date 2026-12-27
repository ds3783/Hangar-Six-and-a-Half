import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Icon } from './Icon'

type CopyState = 'idle' | 'copied' | 'failed'

/**
 * Copies exactly `text` with the clipboard call of the renderer. The visible label changes for about two
 * seconds and is announced through a polite live region. Never use it for a value that can be a secret.
 */
export function CopyButton({ text, what }: { text: string; what: string }) {
  const [state, setState] = useState<CopyState>('idle')
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  useEffect(() => () => clearTimeout(timer.current), [])

  async function copy() {
    let next: CopyState = 'failed'
    try {
      if (navigator.clipboard) {
        await navigator.clipboard.writeText(text)
        next = 'copied'
      }
    } catch {
      next = 'failed'
    }
    setState(next)
    clearTimeout(timer.current)
    timer.current = setTimeout(() => setState('idle'), 2000)
  }

  const label = state === 'copied' ? 'Copied' : state === 'failed' ? 'Copy failed' : 'Copy'
  return (
    <>
      <button type="button" className="btn sm copy" aria-label={`Copy ${what}`} onClick={() => void copy()}>
        <Icon name="copy" />
        {label}
      </button>
      <span className="sr-only" aria-live="polite">
        {state === 'idle' ? '' : label}
      </span>
    </>
  )
}

/**
 * Monospace text with a copy button next to it (not inside it, so the text content of the block stays the
 * text alone). `what` names what the button copies, for example "fingerprint".
 */
export function CodeBlock({
  text,
  what,
  testId,
  ariaLabel,
  pre,
  children
}: {
  text: string
  what: string
  testId?: string
  ariaLabel?: string
  pre?: boolean
  children?: ReactNode
}) {
  const Tag = pre ? 'pre' : 'code'
  return (
    <div className="code">
      <Tag className="codetext" data-testid={testId} aria-label={ariaLabel}>
        {children ?? text}
      </Tag>
      <CopyButton text={text} what={what} />
    </div>
  )
}
