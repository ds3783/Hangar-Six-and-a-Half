import { readFile, stat, writeFile, readdir } from 'node:fs/promises'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { JsonStore, JsonStoreError } from '../src/main/core/json-store'
import { tmpDir } from './helpers/tmp'

interface Doc { version: 1; n: number }
const empty = (): Doc => ({ version: 1, n: 0 })

describe('JsonStore', () => {
  it('reads a missing file as the empty value', async () => {
    const dir = await tmpDir()
    expect(await new JsonStore<Doc>(join(dir, 'a.json'), 1, empty).read()).toEqual({ version: 1, n: 0 })
  })

  it('writes with mode 0600 and round-trips', async () => {
    const dir = await tmpDir()
    const store = new JsonStore<Doc>(join(dir, 'a.json'), 1, empty)
    await store.write({ version: 1, n: 7 })
    expect((await stat(join(dir, 'a.json'))).mode & 0o777).toBe(0o600)
    expect(await store.read()).toEqual({ version: 1, n: 7 })
  })

  it('keeps the previous content when the write fails between temp file and rename', async () => {
    const dir = await tmpDir()
    const path = join(dir, 'a.json')
    await new JsonStore<Doc>(path, 1, empty).write({ version: 1, n: 1 })
    const failing = new JsonStore<Doc>(path, 1, empty, {
      beforeRename: () => {
        throw new Error('simulated crash')
      }
    })
    await expect(failing.write({ version: 1, n: 2 })).rejects.toThrow('simulated crash')
    expect(JSON.parse(await readFile(path, 'utf8'))).toEqual({ version: 1, n: 1 })
    expect(await readdir(dir)).toEqual(['a.json']) // no temp file left behind
  })

  it('enters an error state on invalid JSON, refuses writes and leaves the file untouched', async () => {
    const dir = await tmpDir()
    const path = join(dir, 'a.json')
    await writeFile(path, '{not json')
    const store = new JsonStore<Doc>(path, 1, empty)
    await expect(store.read()).rejects.toMatchObject({ code: 'CORRUPT' })
    await expect(store.write({ version: 1, n: 1 })).rejects.toBeInstanceOf(JsonStoreError)
    expect(await readFile(path, 'utf8')).toBe('{not json')
  })

  it('treats an unknown version as an error state', async () => {
    const dir = await tmpDir()
    const path = join(dir, 'a.json')
    await writeFile(path, JSON.stringify({ version: 99 }))
    const store = new JsonStore<Doc>(path, 1, empty)
    await expect(store.read()).rejects.toMatchObject({ code: 'UNKNOWN_VERSION' })
    await expect(store.write(empty())).rejects.toMatchObject({ code: 'READ_ONLY' })
    expect(JSON.parse(await readFile(path, 'utf8'))).toEqual({ version: 99 })
  })
})

describe('JsonStore modify, shape check and forced overwrite', () => {
  it('serializes read-modify-write: 25 concurrent increments are all counted', async () => {
    const dir = await tmpDir()
    const store = new JsonStore<Doc>(join(dir, 'a.json'), 1, empty)
    await Promise.all(
      Array.from({ length: 25 }, () =>
        store.modify(async (file) => {
          const before = file.n
          await new Promise((r) => setTimeout(r, Math.random() * 5)) // a lost update would show here
          file.n = before + 1
          return { result: undefined, write: true }
        })
      )
    )
    expect((await store.read()).n).toBe(25)
  })

  it('a modify that throws writes nothing and does not block the next one', async () => {
    const dir = await tmpDir()
    const store = new JsonStore<Doc>(join(dir, 'a.json'), 1, empty)
    await store.write({ version: 1, n: 1 })
    await expect(
      store.modify((file) => {
        file.n = 99
        throw new Error('nope')
      })
    ).rejects.toThrow('nope')
    expect((await store.read()).n).toBe(1)
    await store.modify((file) => ({ result: (file.n = 2), write: true }))
    expect((await store.read()).n).toBe(2)
  })

  it('a value the shape check rejects is treated as corruption and left untouched', async () => {
    const dir = await tmpDir()
    const path = join(dir, 'a.json')
    await writeFile(path, JSON.stringify({ version: 1, n: 'not a number' }))
    const store = new JsonStore<Doc>(path, 1, empty, {}, (v) => typeof v.n === 'number')
    await expect(store.read()).rejects.toMatchObject({ code: 'CORRUPT' })
    await expect(store.modify((f) => ({ result: f, write: true }))).rejects.toMatchObject({ code: 'CORRUPT' })
    expect(JSON.parse(await readFile(path, 'utf8')).n).toBe('not a number')
  })

  it('forceWrite replaces an unreadable file and clears the error state', async () => {
    const dir = await tmpDir()
    const path = join(dir, 'a.json')
    await writeFile(path, '{broken')
    const store = new JsonStore<Doc>(path, 1, empty)
    await expect(store.read()).rejects.toBeTruthy()
    await expect(store.write(empty())).rejects.toMatchObject({ code: 'READ_ONLY' })
    await store.forceWrite({ version: 1, n: 5 })
    expect(store.errorState).toBeUndefined()
    expect(await store.read()).toEqual({ version: 1, n: 5 })
  })
})
