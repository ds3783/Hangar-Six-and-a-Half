import { readdirSync, readFileSync } from 'node:fs'
import { basename, join } from 'node:path'
import { createMemoryDataCipher } from '../../src/main/core/data-cipher'
import { indexLineAad, opLineAad } from '../../src/main/core/logs'

/** The cipher stores built without AuthService use: fixed key, role = the whole path. */
export const testData = createMemoryDataCipher()

/** The text of a data file made by a default-built store: opened when sealed, as is otherwise. */
export function readDataText(path: string): string {
  const bytes = readFileSync(path)
  return testData.isSealed(bytes) ? testData.open(testData.roleOf(path), bytes).toString('utf8') : bytes.toString('utf8')
}

/** The text of one log file (an operation file or a month index): every line opened with its authenticated data. */
export function readLogFileText(path: string): string {
  const name = basename(path, '.jsonl')
  const month = basename(join(path, '..'))
  let position = 0
  return readFileSync(path, 'utf8')
    .split('\n')
    .filter((l) => l.trim() !== '')
    .map((line) => {
      if (!testData.isSealedLine(line)) return line
      return testData.openLine(name === 'index' ? indexLineAad(month) : opLineAad(name, position++), line)
    })
    .join('\n')
}

/** All log files below a logs folder, opened and joined. */
export function readAllLogs(logsDir: string): string {
  const texts: string[] = []
  for (const m of readdirSync(logsDir)) for (const f of readdirSync(join(logsDir, m))) if (f.endsWith('.jsonl')) texts.push(readLogFileText(join(logsDir, m, f)))
  return texts.join('\n')
}
