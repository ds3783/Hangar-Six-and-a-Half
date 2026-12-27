import { createHash } from 'node:crypto'
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { join, relative } from 'node:path'
import { describe, expect, it } from 'vitest'
import { WINDOW_BACKGROUND, WINDOW_OPTIONS, userDataPath } from '../../src/main/window-security'

const root = process.cwd()
const read = (p: string) => readFileSync(join(root, p), 'utf8')

function walk(dir: string, match: RegExp, out: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name)
    if (statSync(p).isDirectory()) walk(p, match, out)
    else if (match.test(name)) out.push(p)
  }
  return out
}

const NAMED = [
  'aliceblue', 'antiquewhite', 'aqua', 'aquamarine', 'azure', 'beige', 'bisque', 'black', 'blanchedalmond', 'blue', 'blueviolet', 'brown',
  'burlywood', 'cadetblue', 'chartreuse', 'chocolate', 'coral', 'cornflowerblue', 'cornsilk', 'crimson', 'cyan', 'darkblue', 'darkcyan',
  'darkgoldenrod', 'darkgray', 'darkgreen', 'darkgrey', 'darkkhaki', 'darkmagenta', 'darkolivegreen', 'darkorange', 'darkorchid', 'darkred',
  'darksalmon', 'darkseagreen', 'darkslateblue', 'darkslategray', 'darkslategrey', 'darkturquoise', 'darkviolet', 'deeppink', 'deepskyblue',
  'dimgray', 'dimgrey', 'dodgerblue', 'firebrick', 'floralwhite', 'forestgreen', 'fuchsia', 'gainsboro', 'ghostwhite', 'gold', 'goldenrod',
  'gray', 'green', 'greenyellow', 'grey', 'honeydew', 'hotpink', 'indianred', 'indigo', 'ivory', 'khaki', 'lavender', 'lavenderblush',
  'lawngreen', 'lemonchiffon', 'lightblue', 'lightcoral', 'lightcyan', 'lightgoldenrodyellow', 'lightgray', 'lightgreen', 'lightgrey',
  'lightpink', 'lightsalmon', 'lightseagreen', 'lightskyblue', 'lightslategray', 'lightslategrey', 'lightsteelblue', 'lightyellow', 'lime',
  'limegreen', 'linen', 'magenta', 'maroon', 'mediumaquamarine', 'mediumblue', 'mediumorchid', 'mediumpurple', 'mediumseagreen',
  'mediumslateblue', 'mediumspringgreen', 'mediumturquoise', 'mediumvioletred', 'midnightblue', 'mintcream', 'mistyrose', 'moccasin',
  'navajowhite', 'navy', 'oldlace', 'olive', 'olivedrab', 'orange', 'orangered', 'orchid', 'palegoldenrod', 'palegreen', 'paleturquoise',
  'palevioletred', 'papayawhip', 'peachpuff', 'peru', 'pink', 'plum', 'powderblue', 'purple', 'rebeccapurple', 'red', 'rosybrown',
  'royalblue', 'saddlebrown', 'salmon', 'sandybrown', 'seagreen', 'seashell', 'sienna', 'silver', 'skyblue', 'slateblue', 'slategray',
  'slategrey', 'snow', 'springgreen', 'steelblue', 'tan', 'teal', 'thistle', 'tomato', 'turquoise', 'violet', 'wheat', 'white',
  'whitesmoke', 'yellow', 'yellowgreen'
]
const NAMED_RE = new RegExp(`(^|[\\s:,(])(${NAMED.join('|')})(?=[\\s;,)!]|$)`, 'i')
const FUNC_RE = /\b(?:rgb|rgba|hsl|hsla|hwb|lab|lch|oklab|oklch|color-mix|color)\(/i
const HEX_RE = /#[0-9a-f]{3,8}\b/i

/** Color literals in the text of a style sheet, found only in declaration values (selectors may contain #id). */
export function cssColorLiterals(css: string): string[] {
  const found: string[] = []
  const text = css.replace(/\/\*[\s\S]*?\*\//g, '')
  for (const m of text.matchAll(/([a-z-]+)\s*:\s*([^;{}]+)/gi)) {
    const value = m[2] as string
    if (HEX_RE.test(value) || FUNC_RE.test(value) || NAMED_RE.test(value)) found.push(`${m[1]}: ${value.trim()}`)
  }
  return found
}

/** Literals in TSX: inline style attributes, and color values in fill / stroke attributes. */
export function tsxColorProblems(src: string): string[] {
  const out: string[] = []
  if (/\sstyle=/.test(src)) out.push('style attribute')
  if (/<style[\s>]/.test(src)) out.push('style element')
  for (const m of src.matchAll(/\b(fill|stroke)=["']([^"']+)["']/g)) {
    if (!['none', 'currentColor'].includes(m[2] as string)) out.push(`${m[1]}="${m[2]}"`)
  }
  if (HEX_RE.test(src.replace(/&#\d+;/g, ''))) out.push('hex color')
  if (FUNC_RE.test(src)) out.push('color function')
  return out
}

describe('color literal rule', () => {
  const cssFiles = walk(join(root, 'src/renderer'), /\.css$/)
  const sources = [
    ...walk(join(root, 'src/renderer'), /\.tsx?$/),
    ...walk(join(root, 'src/shared/ui'), /\.tsx?$/),
    ...walk(join(root, 'src/tools'), /\.tsx$/).filter((p) => p.includes('/ui/'))
  ]

  it('the scan sees the style sheets and the sources (a missing file must not pass)', () => {
    const names = cssFiles.map((f) => relative(root, f)).sort()
    expect(names).toEqual(['src/renderer/styles.css', 'src/renderer/tokens.css'])
    expect(sources.length).toBeGreaterThan(15)
    expect(read('src/renderer/styles.css').length).toBeGreaterThan(5000)
    expect(read('src/renderer/styles.css')).toMatch(/\.h6 \.btn\.primary/)
    expect(read('src/renderer/styles.css')).toMatch(/\.h6 \.step\.failed/)
  })

  it('the scanner itself finds literals (it can fail)', () => {
    expect(cssColorLiterals('a { color: #c33; }')).toHaveLength(1)
    expect(cssColorLiterals('a { border: 1px solid #8884; }')).toHaveLength(1)
    expect(cssColorLiterals('a { background: rgba(0,0,0,.5); }')).toHaveLength(1)
    expect(cssColorLiterals('a { color: red; }')).toHaveLength(1)
    expect(cssColorLiterals('a { background: linear-gradient(45deg, transparent 50%, white 50%); }')).toHaveLength(1)
    expect(cssColorLiterals('a { color: var(--text); background: transparent; border-color: currentColor; }')).toEqual([])
    expect(cssColorLiterals('#x .tab { color: var(--text); }')).toEqual([])
    expect(tsxColorProblems('<div style={{ color: 1 }} />')).toContain('style attribute')
    expect(tsxColorProblems('<svg fill="#fff" />')).toHaveLength(2)
    expect(tsxColorProblems('<svg fill="none" stroke="currentColor" />')).toEqual([])
  })

  it('no style sheet other than tokens.css has a color literal', () => {
    for (const f of cssFiles) {
      if (f.endsWith('tokens.css')) continue
      expect(cssColorLiterals(readFileSync(f, 'utf8')), relative(root, f)).toEqual([])
    }
  })

  it('no source has an inline style, a style element, or a color in fill / stroke', () => {
    for (const f of sources) expect(tsxColorProblems(readFileSync(f, 'utf8')), relative(root, f)).toEqual([])
  })
})

describe('tokens', () => {
  const css = read('src/renderer/tokens.css')
  const blocks = (text: string) => [...text.matchAll(/(?:@media[^{]*\{\s*)?:root\s*\{([^}]*)\}/g)]
  const vars = (body: string) => Object.fromEntries([...body.matchAll(/(--[a-z0-9-]+)\s*:\s*([^;]+);/g)].map((m) => [m[1], (m[2] as string).trim()]))
  const all = blocks(css)
  const light = vars(all[0]?.[1] as string)
  const dark = vars(all[1]?.[1] as string)

  it('the dark block defines every color token of the light block', () => {
    const colors = Object.keys(light).filter((k) => /^(#|rgba?\()/i.test(light[k] as string) || k === '--shadow-dialog')
    expect(colors.length).toBeGreaterThan(25)
    expect(all[1]?.[0]).toMatch(/prefers-color-scheme:\s*dark/)
    expect(colors.filter((k) => !(k in dark))).toEqual([])
  })

  it('light and dark values equal the design tokens (docs/design/tokens.css)', () => {
    const design = read('docs/design/tokens.css')
    const lightBlock = /:root, \[data-theme="light"\] \{([^}]*)\}/.exec(design)?.[1] as string
    const darkBlock = /\[data-theme="dark"\] \{([^}]*)\}/.exec(design)?.[1] as string
    expect(vars(lightBlock)).toBeTruthy()
    for (const [k, v] of Object.entries(vars(lightBlock))) expect(light[k], `light ${k}`).toBe(v)
    for (const [k, v] of Object.entries(vars(darkBlock))) expect(dark[k], `dark ${k}`).toBe(v)
  })

  it('the window background colors equal the --bg tokens', () => {
    expect(WINDOW_BACKGROUND.light.toLowerCase()).toBe((light['--bg'] as string).toLowerCase())
    expect(WINDOW_BACKGROUND.dark.toLowerCase()).toBe((dark['--bg'] as string).toLowerCase())
  })

  it('has the spacing grid, radii and fonts of the design', () => {
    const rest = vars(all[all.length - 1]?.[1] as string)
    expect(rest['--space-2']).toBe('8px')
    expect(rest['--space-4']).toBe('16px')
    expect(rest['--radius-md']).toBe('6px')
    expect(rest['--radius-lg']).toBe('8px')
  })
})

describe('component rules (read from the style sheet text)', () => {
  const css = read('src/renderer/styles.css')
  const rule = (selector: string) => {
    const i = css.indexOf(selector + ' {')
    expect(i, `rule ${selector}`).toBeGreaterThanOrEqual(0)
    return css.slice(i, css.indexOf('}', i))
  }

  it('body text is 13 px', () => {
    expect(rule('\nbody')).toMatch(/font: 13px\/20px/)
  })
  it('the focus ring is 2 px in the focus color with a 2 px offset', () => {
    expect(rule('.h6 :focus-visible')).toMatch(/outline: 2px solid var\(--focus\)/)
    expect(rule('.h6 :focus-visible')).toMatch(/outline-offset: 2px/)
  })
  it('controls use the medium radius, cards and dialogs the large one', () => {
    expect(rule('.h6 :where(button:not(.side, .tab, .op))')).toMatch(/border-radius: var\(--radius-md\)/)
    expect(rule('.h6 .card')).toMatch(/border-radius: var\(--radius-lg\)/)
    expect(rule('.h6 .dialog')).toMatch(/border-radius: var\(--radius-lg\)/)
  })
  it('interactive targets are at least 28 px', () => {
    expect(rule('.h6 :where(button:not(.side, .tab, .op))')).toMatch(/min-height: 28px/)
    expect(rule('.h6 .side')).toMatch(/min-height: 32px/)
    expect(rule('.h6 .tab')).toMatch(/min-height: 32px/)
    expect(rule('.h6 .op')).toMatch(/min-height: 32px/)
    expect(rule('.h6 .check')).toMatch(/min-height: 28px/)
    expect(rule('.h6 input:not([type="checkbox"]), .h6 select, .h6 textarea')).toMatch(/min-height: 30px/)
  })
  it('the sidebar is 200 px, the primary button uses the on-primary text color', () => {
    expect(rule('.h6 .sidebar')).toMatch(/width: 200px/)
    expect(rule('.h6 .btn.primary')).toMatch(/color: var\(--on-primary\)/)
  })
  it('the sheets never switch the theme by a class or an attribute (the system decides)', () => {
    expect(css).not.toMatch(/data-theme/)
    expect(read('src/renderer/tokens.css')).not.toMatch(/data-theme/)
  })
})

describe('window options and icon', () => {
  it('window title and sizes', () => {
    expect(WINDOW_OPTIONS).toEqual({ title: 'Hangar 6½', width: 1100, height: 720, minWidth: 900, minHeight: 600 })
  })

  it('names: the page title and the tray tooltip are "Hangar 6½"; the Cloudflare record comment is unchanged', () => {
    expect(read('src/renderer/index.html')).toContain('<title>Hangar 6½</title>')
    expect(read('src/main/index.ts')).toContain("tray.setToolTip('Hangar 6½')")
    expect(read('src/tools/cert/cloudflare.ts')).toContain('created by Hangar 6½ for certificate validation')
    expect(read('package.json')).toContain('"productName": "Hangar 6½"')
  })

  it('the display name does not move the runtime name or the data folder', () => {
    const pkg = JSON.parse(read('package.json')) as Record<string, unknown> & { build: { appId: string } }
    expect(pkg.name).toBe('hangar6')
    expect(pkg).not.toHaveProperty('productName')
    expect(pkg.build.appId).toBe('local.hangar6')
    expect(userDataPath('/x/Application Support', true)).toBe('/x/Application Support/hangar6')
    expect(userDataPath('/x/Application Support', false)).toBe('/x/Application Support/hangar6-dev')
    const main = read('src/main/index.ts')
    expect(main).toContain("app.setPath('userData'")
    expect(main).not.toMatch(/app\.setName\(/)
  })

  it('the in-window mascot is byte-identical to docs/app-icon.png; the only other PNGs are the generated Dock icon and its 512 px copy for Linux', () => {
    const sha = (p: string) => createHash('sha256').update(readFileSync(join(root, p))).digest('hex')
    const original = sha('docs/app-icon.png')
    expect(sha('src/renderer/assets/app-icon.png')).toBe(original)
    const copies = [...walk(join(root, 'src'), /\.png$/), ...(existsSync(join(root, 'build')) ? walk(join(root, 'build'), /\.png$/) : [])]
    expect(copies.map((p) => relative(root, p))).toEqual(['src/main/assets/dock-icon.png', 'src/main/assets/linux-icons/512x512.png', 'src/renderer/assets/app-icon.png'])
  })

  it('packaging points at that one file, and the main process resolves it from the build, not from docs/', () => {
    const pkg = JSON.parse(read('package.json')) as { build: { mac: { icon: string }; files: string[] } }
    expect(pkg.build.mac.icon).toBe('src/main/assets/dock-icon.png')
    expect(existsSync(join(root, pkg.build.mac.icon))).toBe(true)
    const code = (p: string) => read(p).replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '')
    expect(code('src/main/app-icon.ts')).toContain("'./assets/dock-icon.png?asset'")
    expect(code('src/main/app-icon.ts')).not.toMatch(/docs\//)
    expect(code('src/main/index.ts')).not.toMatch(/from ['"][^'"]*docs\//)
    // only the build output is added; the other entries remove the optional native modules (release-packaging)
    expect(pkg.build.files).toEqual(['out/**', '!node_modules/cpu-features/**', '!node_modules/buildcheck/**', '!node_modules/nan/**', '!**/*.node'])
  })
})

describe('style sheet rules that keep controls usable', () => {
  const css = read('src/renderer/styles.css')

  it('the show/hide control is positioned at the bottom of its input box (UA6 R-L3)', () => {
    expect(css).toMatch(/\.h6 \.pwfield \{[^}]*position: relative/)
    expect(css).toMatch(/\.h6 \.pwtoggle \{[^}]*position: absolute[^}]*bottom: 1px/)
  })

  it('.sr-only hides by clipping to 1 px, never with display: none', () => {
    const rule = /\.h6 \.sr-only \{([^}]*)\}/.exec(css)?.[1] as string
    expect(rule).toMatch(/position: absolute; width: 1px; height: 1px/)
    expect(rule).toMatch(/clip: rect\(0, 0, 0, 0\)/)
    expect(css).not.toMatch(/\.sr-only[^{]*\{[^}]*display: none/)
  })

  it('only the programmatically focused content area removes the focus outline', () => {
    const removers = [...css.matchAll(/([^{}]+)\{[^}]*\boutline(?:-style)?:\s*(?:none|0)\b/g)].map((m) => (m[1] as string).replace(/\/\*[\s\S]*?\*\//g, '').trim())
    expect(removers).toEqual(['.h6 .content:focus'])
  })

  it('every screen root carries the h6 class, which the control and focus rules hang on', () => {
    for (const file of ['App', 'LockScreen', 'SetPasswordScreen', 'Root']) {
      const roots = [...read(`src/renderer/${file}.tsx`).matchAll(/<main className=["'{`]+([^"'}`]*)/g)].map((m) => m[1] as string)
      for (const name of roots.filter((n) => !/^content\b/.test(n))) expect(name.split(' '), `${file}: ${name}`).toContain('h6')
    }
    expect(read('src/renderer/App.tsx')).toContain('className="shell h6"')
  })

  it('the tokens are loaded before the component styles', () => {
    const entry = read('src/renderer/main.tsx')
    expect(entry.indexOf("'./tokens.css'")).toBeGreaterThan(-1)
    expect(entry.indexOf("'./tokens.css'")).toBeLessThan(entry.indexOf("'./styles.css'"))
  })

  it('no source text uses the old product name "Hangar6"', () => {
    const files = ['src/renderer', 'src/shared', 'src/main'].flatMap((d) => walk(join(root, d), /\.(tsx?|html)$/))
    expect(files.filter((f) => /Hangar6/.test(readFileSync(f, 'utf8'))).map((f) => relative(root, f))).toEqual([])
  })
})

describe('contrast of the token pairs in use', () => {
  const tokens = read('src/renderer/tokens.css')
  const parse = (body: string) => Object.fromEntries([...body.matchAll(/(--[a-z0-9-]+)\s*:\s*(#[0-9a-f]{6})\s*;/gi)].map((m) => [m[1] as string, m[2] as string]))
  const [light, dark] = [...tokens.matchAll(/:root\s*\{([^}]*)\}/g)].map((m) => parse(m[1] as string))
  const luminance = (hex: string) => {
    const [r, g, b] = [1, 3, 5].map((i) => {
      const s = parseInt(hex.slice(i, i + 2), 16) / 255
      return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4
    }) as [number, number, number]
    return 0.2126 * r + 0.7152 * g + 0.0722 * b
  }
  const contrast = (a: string, b: string) => (Math.max(luminance(a), luminance(b)) + 0.05) / (Math.min(luminance(a), luminance(b)) + 0.05)

  // foreground token, then every background token it is drawn on
  const TEXT: [string, string[]][] = [
    ['--text', ['--bg', '--surface', '--surface-sunken', '--hover', '--selected', '--primary-bg', '--warning-bg', '--error-bg', '--success-bg', '--neutral-bg']],
    ['--text-muted', ['--bg', '--surface', '--surface-sunken']],
    ['--error', ['--bg', '--surface', '--surface-sunken', '--selected', '--hover', '--error-bg']],
    ['--success', ['--bg', '--success-bg']],
    ['--warning', ['--warning-bg']],
    ['--neutral', ['--bg', '--neutral-bg']],
    ['--primary-text', ['--bg', '--surface', '--surface-sunken', '--primary-bg']],
    ['--on-primary', ['--primary', '--primary-hover']],
    ['--on-danger', ['--danger-fill']]
  ]
  const EDGES: [string, string[]][] = [
    ['--border-control', ['--bg', '--surface']],
    ['--focus', ['--bg', '--surface', '--surface-sunken']],
    ['--error', ['--surface']]
  ]
  const below = (values: Record<string, string>, pairs: [string, string[]][], min: number) =>
    pairs.flatMap(([fg, bgs]) => bgs.filter((bg) => !(contrast(values[fg]!, values[bg]!) >= min)).map((bg) => `${fg} on ${bg}`))

  it('text is at least 4.5:1 and control edges and the focus ring at least 3:1, light and dark', () => {
    expect(contrast('#000000', '#ffffff')).toBeCloseTo(21, 1)
    for (const [name, values] of [['light', light!], ['dark', dark!]] as const) {
      expect(below(values, TEXT, 4.5), name).toEqual([])
      expect(below(values, EDGES, 3), name).toEqual([])
    }
  })
})

describe('host result card', () => {
  it('gives the status badge no margin of its own, as in the mockup (D-HPR-2)', () => {
    expect(read('src/renderer/styles.css')).not.toMatch(/\.hostcard \.badge\s*\{[^}]*margin/)
  })
})
