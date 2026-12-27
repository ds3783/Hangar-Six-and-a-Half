import type { ComponentType } from 'react'
import type { ToolPageProps } from '../shared/ui/tool-page'

/**
 * Renderer pages of tools, loaded lazily. Mirrors the registry in the main process:
 * adding a tool adds one line here. A registered tool without an entry shows a "no page" placeholder.
 */
export const toolPages: Record<string, () => Promise<{ default: ComponentType<ToolPageProps> }>> = {
  cert: () => import('../tools/cert/ui/Page')
}
