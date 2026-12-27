import { Suspense, lazy, useMemo, type ComponentType } from 'react'
import type { ToolInfo } from '../shared/ipc'
import type { StatusEvent } from '../shared/api-types'
import type { ToolPageProps } from '../shared/ui/tool-page'
import { toolPages } from './tools'

/** Hosts one tool's page. Failed tools show their error; tools without a renderer entry show a placeholder. */
export function ToolPage({ tool, onStatus }: { tool: ToolInfo; onStatus?: (s: StatusEvent) => void }) {
  const Page = useMemo<ComponentType<ToolPageProps> | undefined>(() => {
    const loader = toolPages[tool.id]
    return loader ? lazy(loader) : undefined
  }, [tool.id])

  if (tool.status === 'failed') {
    return (
      <section>
        <h1>{tool.title}</h1>
        <p role="alert">This tool failed to start: {tool.error ?? 'unknown error'}</p>
      </section>
    )
  }
  if (!Page) {
    return (
      <section>
        <h1>{tool.title}</h1>
        <p>No page for this tool.</p>
      </section>
    )
  }
  return (
    <section>
      <h1>{tool.title}</h1>
      <Suspense fallback={<p>Loading…</p>}>
        <Page onStatus={onStatus} />
      </Suspense>
    </section>
  )
}
