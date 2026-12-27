import { DATA_PATHS as CERT_DATA_PATHS } from '../tools/cert/paths'
import type { ToolLoader } from './tool-loader'

/**
 * The explicit list of tools. Adding a tool is one new directory under `src/tools/`
 * plus one line here; no existing tool changes. Tools are imported lazily (see `loadTools`)
 * so a module that throws while loading fails only that tool.
 */
export const toolLoaders: ToolLoader[] = [
  { id: 'cert', title: 'Certificates', dataPaths: CERT_DATA_PATHS, load: async () => (await import('../tools/cert')).certTool }
]
