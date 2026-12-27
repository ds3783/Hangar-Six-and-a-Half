import type { ReactNode } from 'react'

/** 16 px line icons from the design: 1.6 px stroke, drawn in the current text color. */
export type IconName = 'check' | 'x' | 'warn' | 'err' | 'info' | 'ok' | 'dash' | 'spin' | 'hour' | 'lock' | 'down' | 'copy' | 'eye' | 'eyeoff'

const SHAPES: Record<IconName, ReactNode> = {
  check: <path d="M3 8.5l3.2 3L13 4.5" />,
  x: <path d="M4 4l8 8M12 4l-8 8" />,
  warn: (
    <>
      <path d="M8 2l6.5 11.5h-13z" />
      <path d="M8 6.5v3.2M8 11.6v.1" />
    </>
  ),
  err: (
    <>
      <path d="M5.2 1.8h5.6l3.4 3.4v5.6l-3.4 3.4H5.2l-3.4-3.4V5.2z" />
      <path d="M5.8 5.8l4.4 4.4M10.2 5.8l-4.4 4.4" />
    </>
  ),
  info: (
    <>
      <circle cx="8" cy="8" r="6.2" />
      <path d="M8 7.2v4M8 4.9v.1" />
    </>
  ),
  ok: (
    <>
      <circle cx="8" cy="8" r="6.2" />
      <path d="M5.2 8.3l2 1.9 3.6-4" />
    </>
  ),
  dash: <circle cx="8" cy="8" r="6.2" strokeDasharray="2.4 2.4" />,
  spin: <path d="M8 1.8a6.2 6.2 0 1 1-6.2 6.2" />,
  hour: <path d="M4 2h8M4 14h8M5 2c0 3 3 4 3 6s-3 3-3 6M11 2c0 3-3 4-3 6s3 3 3 6" />,
  lock: (
    <>
      <rect x="3" y="7" width="10" height="7" rx="1.5" />
      <path d="M5.2 7V5a2.8 2.8 0 0 1 5.6 0v2" />
    </>
  ),
  down: <path d="M4 6l4 4 4-4" />,
  eye: (
    <>
      <path d="M1.5 8s2.4-4.5 6.5-4.5S14.5 8 14.5 8s-2.4 4.5-6.5 4.5S1.5 8 1.5 8z" />
      <circle cx="8" cy="8" r="2" />
    </>
  ),
  eyeoff: (
    <>
      <path d="M1.5 8s2.4-4.5 6.5-4.5S14.5 8 14.5 8s-2.4 4.5-6.5 4.5S1.5 8 1.5 8z" />
      <circle cx="8" cy="8" r="2" />
      <path d="M2.5 2.5l11 11" />
    </>
  ),
  copy: (
    <>
      <rect x="5.5" y="5.5" width="8" height="8" rx="1.5" />
      <path d="M10.5 3.5v-1h-8v8h1" />
    </>
  )
}

/** Hidden from assistive technology: every icon is shown next to a text label. */
export function Icon({ name, className }: { name: IconName; className?: string }) {
  const cls = ['i', name === 'spin' ? 'spin' : '', className ?? ''].filter(Boolean).join(' ')
  return (
    <svg
      className={cls}
      data-icon={name}
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.6}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {SHAPES[name]}
    </svg>
  )
}

export type Tone = 'success' | 'error' | 'warning' | 'neutral'

export const TONE_ICON: Record<Tone, IconName> = { success: 'ok', error: 'err', warning: 'warn', neutral: 'info' }

export type StepStatus = 'pending' | 'running' | 'ok' | 'waiting' | 'failed'

/** The icon shape of each step status. */
export const STEP_ICON: Record<StepStatus, IconName> = { pending: 'dash', running: 'spin', ok: 'ok', waiting: 'hour', failed: 'err' }
