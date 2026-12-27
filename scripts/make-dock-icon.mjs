// Generates the rounded Dock and package icon from docs/app-icon.png, with Node built-ins only.
//   node scripts/make-dock-icon.mjs            writes src/main/assets/dock-icon.png
// The pure function makeDockIcon (PNG bytes in, PNG bytes out) is imported by the tests.
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { deflateSync, inflateSync } from 'node:zlib'

export const CANVAS = 1024
export const CONTENT = 824 // macOS icon grid: 100 px margin on every side
export const RADIUS = 185 // about 22.37 percent of 824
const SUPER = 4 // 4 x 4 sub-samples per edge pixel
const SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])

/** Decodes an 8-bit, non-interlaced RGB or RGBA PNG to { width, height, channels, data }. */
export function decodePng(bytes) {
  const buf = Buffer.from(bytes)
  if (buf.length < 8 || !buf.subarray(0, 8).equals(SIGNATURE)) throw new Error('not a PNG file')
  let pos = 8
  let header
  const parts = []
  while (pos + 8 <= buf.length) {
    const len = buf.readUInt32BE(pos)
    const type = buf.toString('ascii', pos + 4, pos + 8)
    const data = buf.subarray(pos + 8, pos + 8 + len)
    if (type === 'IHDR') header = data
    else if (type === 'IDAT') parts.push(data)
    else if (type === 'IEND') break
    pos += 12 + len
  }
  if (!header) throw new Error('PNG has no IHDR chunk')
  const width = header.readUInt32BE(0)
  const height = header.readUInt32BE(4)
  const depth = header[8]
  const colorType = header[9]
  const interlace = header[12]
  if (depth !== 8 || (colorType !== 2 && colorType !== 6) || interlace !== 0) {
    throw new Error(`unsupported PNG: only 8-bit non-interlaced RGB or RGBA is supported (depth ${depth}, color type ${colorType}, interlace ${interlace})`)
  }
  const channels = colorType === 2 ? 3 : 4
  const stride = width * channels
  const raw = inflateSync(Buffer.concat(parts))
  if (raw.length !== height * (stride + 1)) throw new Error('PNG data has the wrong length')
  const data = Buffer.alloc(height * stride)
  for (let y = 0; y < height; y++) {
    const filter = raw[y * (stride + 1)]
    const src = y * (stride + 1) + 1
    const dst = y * stride
    for (let i = 0; i < stride; i++) {
      const x = raw[src + i]
      const a = i >= channels ? data[dst + i - channels] : 0
      const b = y > 0 ? data[dst - stride + i] : 0
      const c = i >= channels && y > 0 ? data[dst - stride + i - channels] : 0
      let v
      if (filter === 0) v = x
      else if (filter === 1) v = x + a
      else if (filter === 2) v = x + b
      else if (filter === 3) v = x + ((a + b) >> 1)
      else if (filter === 4) {
        const p = a + b - c
        const pa = Math.abs(p - a)
        const pb = Math.abs(p - b)
        const pc = Math.abs(p - c)
        v = x + (pa <= pb && pa <= pc ? a : pb <= pc ? b : c)
      } else throw new Error(`unknown PNG row filter ${filter}`)
      data[dst + i] = v & 255
    }
  }
  return { width, height, channels, data }
}

function crc32(buf) {
  let c = ~0
  for (const b of buf) {
    c ^= b
    for (let k = 0; k < 8; k++) c = c & 1 ? (c >>> 1) ^ 0xedb88320 : c >>> 1
  }
  return ~c >>> 0
}

function chunk(type, data) {
  const len = Buffer.alloc(4)
  len.writeUInt32BE(data.length)
  const body = Buffer.concat([Buffer.from(type, 'ascii'), data])
  const crc = Buffer.alloc(4)
  crc.writeUInt32BE(crc32(body))
  return Buffer.concat([len, body, crc])
}

/** Encodes RGBA pixels as a PNG: fixed compression level, filter 0, no time or text chunks. */
export function encodePng(width, height, rgba) {
  const stride = width * 4
  const raw = Buffer.alloc(height * (stride + 1))
  for (let y = 0; y < height; y++) {
    raw[y * (stride + 1)] = 0
    rgba.copy(raw, y * (stride + 1) + 1, y * stride, (y + 1) * stride)
  }
  const header = Buffer.alloc(13)
  header.writeUInt32BE(width, 0)
  header.writeUInt32BE(height, 4)
  header[8] = 8
  header[9] = 6
  return Buffer.concat([SIGNATURE, chunk('IHDR', header), chunk('IDAT', deflateSync(raw, { level: 9 })), chunk('IEND', Buffer.alloc(0))])
}

/** For each destination index, the source indexes and weights that cover it (area averaging). */
function axisWeights(srcSize, dstSize) {
  const scale = srcSize / dstSize
  const out = []
  for (let d = 0; d < dstSize; d++) {
    const from = d * scale
    const to = (d + 1) * scale
    const idx = []
    const w = []
    for (let s = Math.floor(from); s < Math.min(srcSize, Math.ceil(to)); s++) {
      const cover = Math.min(to, s + 1) - Math.max(from, s)
      if (cover > 0) {
        idx.push(s)
        w.push(cover / scale)
      }
    }
    out.push({ idx, w })
  }
  return out
}

/** Fraction (0 to 1) of the pixel at (px, py) of the canvas that lies inside the rounded square. */
function coverage(px, py) {
  const lo = (CANVAS - CONTENT) / 2
  const hi = lo + CONTENT
  let inside = 0
  for (let sy = 0; sy < SUPER; sy++) {
    for (let sx = 0; sx < SUPER; sx++) {
      const x = px + (sx + 0.5) / SUPER
      const y = py + (sy + 0.5) / SUPER
      if (x < lo || x > hi || y < lo || y > hi) continue
      const cx = x < lo + RADIUS ? lo + RADIUS : x > hi - RADIUS ? hi - RADIUS : x
      const cy = y < lo + RADIUS ? lo + RADIUS : y > hi - RADIUS ? hi - RADIUS : y
      if ((x - cx) ** 2 + (y - cy) ** 2 <= RADIUS ** 2) inside++
    }
  }
  return inside / (SUPER * SUPER)
}

/** PNG bytes (8-bit RGB or RGBA) to the rounded 1024 x 1024 RGBA icon as PNG bytes. */
export function makeDockIcon(sourcePng) {
  const src = decodePng(sourcePng)
  const margin = (CANVAS - CONTENT) / 2
  const xs = axisWeights(src.width, CONTENT)
  const ys = axisWeights(src.height, CONTENT)
  const out = Buffer.alloc(CANVAS * CANVAS * 4) // fully transparent
  for (let py = 0; py < CANVAS; py++) {
    if (py < margin || py >= margin + CONTENT) continue
    for (let px = 0; px < CANVAS; px++) {
      if (px < margin || px >= margin + CONTENT) continue
      const cov = coverage(px, py)
      if (cov === 0) continue
      const wx = xs[px - margin]
      const wy = ys[py - margin]
      let r = 0
      let g = 0
      let b = 0
      let a = 0
      for (let j = 0; j < wy.idx.length; j++) {
        for (let i = 0; i < wx.idx.length; i++) {
          const w = wy.w[j] * wx.w[i]
          const o = (wy.idx[j] * src.width + wx.idx[i]) * src.channels
          const sa = src.channels === 4 ? src.data[o + 3] / 255 : 1
          r += src.data[o] * w * sa
          g += src.data[o + 1] * w * sa
          b += src.data[o + 2] * w * sa
          a += w * sa
        }
      }
      const o = (py * CANVAS + px) * 4
      if (a > 0) {
        out[o] = Math.round(r / a)
        out[o + 1] = Math.round(g / a)
        out[o + 2] = Math.round(b / a)
      }
      out[o + 3] = Math.round(255 * cov * a)
    }
  }
  return encodePng(CANVAS, CANVAS, out)
}

const here = dirname(fileURLToPath(import.meta.url))
export const SOURCE_PATH = join(here, '..', 'docs', 'app-icon.png')
export const OUTPUT_PATH = join(here, '..', 'src', 'main', 'assets', 'dock-icon.png')

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  mkdirSync(dirname(OUTPUT_PATH), { recursive: true })
  const bytes = makeDockIcon(readFileSync(SOURCE_PATH))
  writeFileSync(OUTPUT_PATH, bytes)
  console.log(`wrote ${OUTPUT_PATH} (${bytes.length} bytes)`)
}
