import { spawnSync } from 'node:child_process'
import { copyFileSync, mkdirSync, readFileSync, realpathSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { deflateSync } from 'node:zlib'
import { describe, expect, it } from 'vitest'
import { CANVAS, CONTENT, OUTPUT_PATH, RADIUS, SOURCE_PATH, decodePng, encodePng, makeDockIcon } from '../../scripts/make-dock-icon.mjs'
import { tmpDir } from '../helpers/tmp'

const source = readFileSync(SOURCE_PATH as string)
const margin = ((CANVAS as number) - (CONTENT as number)) / 2

type Decoded = { width: number; height: number; channels: number; data: Buffer }
const decode = decodePng as (b: Uint8Array) => Decoded
const make = makeDockIcon as (b: Uint8Array) => Buffer
const alpha = (img: Decoded, x: number, y: number) => img.data[(y * img.width + x) * img.channels + 3] as number

describe('generated Dock icon', () => {
  const generated = make(source)
  const img = decode(generated)

  it('two runs give identical bytes', () => {
    expect(make(source).equals(generated)).toBe(true)
  })

  it('is 1024 x 1024 with an alpha channel', () => {
    expect([img.width, img.height, img.channels]).toEqual([1024, 1024, 4])
  })

  it('the four corners and the whole outer margin are transparent, the center is opaque', () => {
    const last = img.width - 1
    for (const [x, y] of [[0, 0], [last, 0], [0, last], [last, last]] as const) expect(alpha(img, x, y)).toBe(0)
    expect(alpha(img, 512, 512)).toBe(255)
    expect(alpha(img, 50, 512)).toBe(0)
    for (let i = 0; i < img.width; i++) {
      for (const d of [0, margin - 1, img.width - 1, img.width - margin]) {
        expect(alpha(img, i, d)).toBe(0)
        expect(alpha(img, d, i)).toBe(0)
      }
    }
  })

  it('the corners of the content square are cut by the radius, the edge middles are opaque', () => {
    expect(alpha(img, margin + 2, margin + 2)).toBe(0)
    expect(alpha(img, margin + (RADIUS as number), margin + 2)).toBe(255)
    expect(alpha(img, margin + 2, margin + (RADIUS as number))).toBe(255)
    // on the arc the pixel is partly covered
    const d = Math.round((RADIUS as number) * (1 - Math.SQRT1_2))
    const a = alpha(img, margin + d, margin + d)
    expect(a).toBeGreaterThan(0)
    expect(a).toBeLessThan(255)
  })

  it('the committed file has the same pixels as a fresh generation', () => {
    const committed = decode(readFileSync(OUTPUT_PATH as string))
    expect(committed.width).toBe(img.width)
    expect(committed.data.equals(img.data)).toBe(true)
  })

  it('refuses input it does not support', () => {
    expect(() => make(Buffer.from('not a png'))).toThrow(/not a PNG/)
    const gray = encodePng as (w: number, h: number, d: Buffer) => Buffer
    const png = gray(2, 2, Buffer.alloc(16))
    png[8 + 8 + 8] = 16 // bit depth of the IHDR chunk
    expect(() => make(png)).toThrow(/unsupported PNG/)
  })
})

describe('Dock icon generator: coverage of the shape, accepted inputs and the command line', () => {
  const encode = encodePng as (w: number, h: number, d: Buffer) => Buffer
  const crc = (b: Buffer) => {
    let c = ~0
    for (const x of b) {
      c ^= x
      for (let k = 0; k < 8; k++) c = c & 1 ? (c >>> 1) ^ 0xedb88320 : c >>> 1
    }
    return ~c >>> 0
  }
  /** A 4 x 4 PNG with the given header fields and matching image data. */
  function craft(depth: number, colorType: number, interlace: number, bytesPerPixel: number): Buffer {
    const chunk = (type: string, data: Buffer) => {
      const body = Buffer.concat([Buffer.from(type, 'latin1'), data])
      const out = Buffer.alloc(body.length + 8)
      out.writeUInt32BE(data.length, 0)
      body.copy(out, 4)
      out.writeUInt32BE(crc(body), out.length - 4)
      return out
    }
    const header = Buffer.alloc(13)
    header.writeUInt32BE(4, 0)
    header.writeUInt32BE(4, 4)
    header.set([depth, colorType, 0, 0, interlace], 8)
    const rows = Buffer.alloc(4 * (4 * bytesPerPixel + 1))
    const signature = encode(1, 1, Buffer.alloc(4)).subarray(0, 8)
    return Buffer.concat([signature, chunk('IHDR', header), chunk('IDAT', deflateSync(rows)), chunk('IEND', Buffer.alloc(0))])
  }

  it('every pixel more than 1.5 px inside the rounded square is opaque', () => {
    const img = decode(make(source))
    const lo = margin
    const hi = img.width - margin
    const r = RADIUS as number
    let checked = 0
    let holes = 0
    for (let y = lo + 2; y < hi - 2; y++) {
      for (let x = lo + 2; x < hi - 2; x++) {
        const cx = Math.min(Math.max(x + 0.5, lo + r), hi - r)
        const cy = Math.min(Math.max(y + 0.5, lo + r), hi - r)
        if (Math.hypot(x + 0.5 - cx, y + 0.5 - cy) > r - 1.5) continue
        checked++
        if (alpha(img, x, y) !== 255) holes++
      }
    }
    expect(checked).toBeGreaterThan(600_000)
    expect(holes).toBe(0)
  })

  it('accepts 8-bit RGB and RGBA; refuses 16-bit, interlaced, palette and gray input', () => {
    expect(() => make(craft(8, 2, 0, 3))).not.toThrow()
    expect(() => make(craft(8, 6, 0, 4))).not.toThrow()
    for (const bad of [craft(16, 6, 0, 8), craft(8, 6, 1, 4), craft(8, 3, 0, 1), craft(8, 0, 0, 1)]) expect(() => make(bad)).toThrow(/unsupported PNG/)
  })

  it('the script writes the icon; for an unsupported source it fails and leaves the old output', async () => {
    const dir = realpathSync(await tmpDir()) // the script compares its own resolved path with argv
    mkdirSync(join(dir, 'scripts'))
    mkdirSync(join(dir, 'docs'))
    copyFileSync('scripts/make-dock-icon.mjs', join(dir, 'scripts/make-dock-icon.mjs'))
    copyFileSync('docs/app-icon.png', join(dir, 'docs/app-icon.png'))
    const run = () => spawnSync(process.execPath, [join(dir, 'scripts/make-dock-icon.mjs')], { cwd: dir, encoding: 'utf8' })
    const out = join(dir, 'src/main/assets/dock-icon.png')
    expect(run().status).toBe(0)
    const written = readFileSync(out)
    expect(written.equals(make(source))).toBe(true)
    writeFileSync(join(dir, 'docs/app-icon.png'), craft(16, 6, 0, 8))
    const failed = run()
    expect(failed.status).not.toBe(0)
    expect(failed.stderr).toContain('unsupported PNG')
    expect(readFileSync(out).equals(written)).toBe(true)
  })
})
