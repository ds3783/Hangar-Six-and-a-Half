import type { ToolModule } from './tools'

/** One entry of the tool list: the module is imported lazily so an import-time error stays local. */
export interface ToolLoader {
  id: string
  title: string
  load(): Promise<ToolModule>
  /** Files and folders of the tool directly in the app data folder; a reset erases them. */
  dataPaths?: readonly string[]
}

export interface LoadedTools {
  modules: ToolModule[]
  failures: { id: string; title: string; error: string }[]
}

/** Imports every tool. A tool whose module throws (at import or while being read) is reported and skipped. */
export async function loadTools(loaders: ToolLoader[]): Promise<LoadedTools> {
  const modules: ToolModule[] = []
  const failures: LoadedTools['failures'] = []
  for (const l of loaders) {
    try {
      modules.push(await l.load())
    } catch (e) {
      failures.push({ id: l.id, title: l.title, error: e instanceof Error ? e.message : String(e) })
    }
  }
  return { modules, failures }
}
