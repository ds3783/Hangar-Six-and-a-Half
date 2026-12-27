// Screenshots of the built app (run `npm run build` first): every mockup state of docs/design in the light and the
// dark theme, forced through the Electron theme source, each at the full height of its content. The files are named
// "<folder>-<Mockup>-<theme>.png". Usage: npm run capture [out-dir] [scenario...]
// Output default: docs/qa/ui-redesign/screens. The bridge answers from fixtures.cjs; no real data is read.
const { app, BrowserWindow, nativeTheme } = require('electron')
const { mkdirSync, mkdtempSync, writeFileSync } = require('node:fs')
const { tmpdir } = require('node:os')
const { join, resolve } = require('node:path')
const { SCENARIOS } = require('./fixtures.cjs')

const root = resolve(__dirname, '../..')
const args = process.argv.slice(2).filter((a) => !a.startsWith('--') && a !== '.' && !a.endsWith('main.cjs'))
const outDir = resolve(args[0] && !SCENARIOS.some((s) => s.name === args[0]) ? args[0] : join(root, 'docs/qa/ui-redesign/screens'))
const only = args.filter((a) => SCENARIOS.some((s) => s.name === a))

// the page helpers: find a control by its accessible name or text and act on it
const DRIVER = `(() => {
  const norm = (s) => (s || '').replace(/\\s+/g, ' ').trim()
  const nameOf = (el) => norm(el.getAttribute('aria-label') || el.textContent)
  const find = (sel, label) => [...document.querySelectorAll(sel)].find((el) => nameOf(el) === label)
  const setValue = (el, v) => {
    const proto = el.tagName === 'SELECT' ? HTMLSelectElement.prototype : HTMLInputElement.prototype
    Object.getOwnPropertyDescriptor(proto, 'value').set.call(el, v)
    el.dispatchEvent(new Event('input', { bubbles: true }))
    el.dispatchEvent(new Event('change', { bubbles: true }))
  }
  window.__drive = {
    click: (label) => { const el = find('button, [role=tab]', label); if (!el) throw new Error('no button ' + label); el.click() },
    clickText: (text) => { const el = [...document.querySelectorAll('button')].find((b) => b.textContent.includes(text)); if (!el) throw new Error('no button with ' + text); el.click() },
    textarea: (v) => {
      const el = document.querySelector('textarea')
      Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value').set.call(el, v)
      el.dispatchEvent(new Event('input', { bubbles: true }))
    },
    // chooses a file of the given size, as the system file dialog would
    file: (size) => {
      const input = document.querySelector('input[type=file]')
      const data = new DataTransfer()
      data.items.add(new File(['x'.repeat(size)], 'request.csr'))
      input.files = data.files
      input.dispatchEvent(new Event('change', { bubbles: true }))
    },
    // how much of the scrolling content is below the window
    hidden: () => {
      const c = document.querySelector('main.content')
      return Math.max(c ? c.scrollHeight - c.clientHeight : 0, document.documentElement.scrollHeight - window.innerHeight)
    },
    // a button of the open dialog, which may have the name of a button on the page behind it
    dialogClick: (label) => { const el = [...document.querySelectorAll('[role=dialog] button')].find((b) => nameOf(b) === label); if (!el) throw new Error('no dialog button ' + label); el.click() },
    // the checkbox with this label
    check: (label) => { const l = [...document.querySelectorAll('[role=dialog] label')].find((x) => norm(x.textContent) === label); if (!l) throw new Error('no checkbox ' + label); l.control.click() },
    // sizes of the document and of the scrolling content, after trying to scroll both to their end
    measure: () => {
      const d = document.documentElement
      const c = document.querySelector('main.content')
      window.scrollTo(0, 100000)
      if (c) c.scrollTop = c.scrollHeight
      const box = c.getBoundingClientRect()
      const bar = document.querySelector('.statusbar').getBoundingClientRect()
      const copy = [...document.querySelectorAll('.cname .copy')].map((b) => b.getBoundingClientRect())
      return JSON.stringify({
        window: innerWidth + 'x' + innerHeight,
        document: d.scrollHeight + '/' + d.clientHeight,
        windowScrolled: scrollY,
        statusBarBottom: Math.round(bar.bottom),
        contentWidth: c.scrollWidth + '/' + c.clientWidth,
        copyButtonsInside: copy.filter((r) => r.left >= box.left && r.right <= box.right).length + '/' + copy.length
      })
    },
    // any page: what can scroll, how far it did, and whether every control can be brought into the window
    probe: () => {
      const d = document.documentElement
      const c = document.querySelector('main.content')
      const bar = document.querySelector('.statusbar')
      const nav = document.querySelector('nav.sidebar')
      const controls = [...document.querySelectorAll('button, input, select, textarea, a[href]')].filter((e) => e.getClientRects().length > 0)
      const reached = controls.filter((e) => {
        e.scrollIntoView({ block: 'nearest' })
        const r = e.getBoundingClientRect()
        return r.top >= -1 && r.bottom <= innerHeight + 1
      }).length
      window.scrollTo(0, 100000)
      if (c) c.scrollTop = c.scrollHeight
      return JSON.stringify({
        window: innerWidth + 'x' + innerHeight,
        document: d.scrollHeight + '/' + d.clientHeight,
        windowScrolled: Math.round(scrollY),
        content: c ? c.scrollHeight + '/' + c.clientHeight : undefined,
        contentScrolled: c ? Math.round(c.scrollTop) : undefined,
        sidebarTop: nav ? Math.round(nav.getBoundingClientRect().top) : undefined,
        statusBarBottom: bar ? Math.round(bar.getBoundingClientRect().bottom) : undefined,
        controlsReached: reached + '/' + controls.length
      })
    },
    // moves the focus from the top of the content to its last control, which starts out of sight
    focusLast: () => {
      const c = document.querySelector('main.content')
      window.scrollTo(0, 0)
      c.scrollTop = 0
      const all = [...c.querySelectorAll('button, input, select, textarea')].filter((e) => !e.disabled && e.getClientRects().length > 0)
      const last = all[all.length - 1]
      const before = Math.round(last.getBoundingClientRect().bottom)
      last.focus()
      const r = last.getBoundingClientRect()
      return JSON.stringify({
        focused: document.activeElement === last,
        bottomBefore: before,
        bottomAfter: Math.round(r.bottom),
        window: innerWidth + 'x' + innerHeight,
        windowScrolled: Math.round(scrollY),
        contentScrolled: Math.round(c.scrollTop),
        statusBarTop: Math.round(document.querySelector('.statusbar').getBoundingClientRect().top)
      })
    },
    tab: (label) => { const el = find('[role=tab]', label); if (!el) throw new Error('no tab ' + label); el.click() },
    type: (label, v) => {
      const l = [...document.querySelectorAll('label')].find((x) => norm(x.querySelector('span') ? x.querySelector('span').textContent : x.textContent).startsWith(label))
      const el = l && l.querySelector('input, select, textarea')
      if (!el) throw new Error('no field ' + label)
      setValue(el, v)
    }
  }
})()`

const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

const fileName = (scenario) => scenario.name.replace('/', '-')

async function capture(scenario, theme) {
  nativeTheme.themeSource = theme
  const win = new BrowserWindow({
    width: scenario.size?.[0] ?? 1100, height: scenario.size?.[1] ?? 720, useContentSize: true, enableLargerThanScreen: true, show: false,
    webPreferences: { preload: join(__dirname, 'preload.cjs'), additionalArguments: ['--scenario=' + scenario.name], contextIsolation: true, sandbox: false }
  })
  await win.loadFile(join(root, 'out/renderer/index.html'))
  await sleep(700)
  await win.webContents.executeJavaScript(DRIVER)
  const measured = []
  for (const [kind, a, b] of scenario.steps || []) {
    if (kind === 'wait') await sleep(a)
    else if (kind === 'measure' || kind === 'probe' || kind === 'focusLast') measured.push(await win.webContents.executeJavaScript(`window.__drive.${kind}()`))
    else await win.webContents.executeJavaScript(`window.__drive.${kind}(${JSON.stringify(a)}${b === undefined ? '' : ', ' + JSON.stringify(b)})`)
    await sleep(350)
  }
  // full length: the window grows until nothing of the content is scrolled away
  // a scenario with a window size of its own shows what that window shows
  const hidden = scenario.size ? 0 : await win.webContents.executeJavaScript('window.__drive.hidden()')
  if (hidden > 0) win.setContentSize(1100, 720 + Math.ceil(hidden))
  await sleep(300)
  const image = await win.webContents.capturePage()
  writeFileSync(join(outDir, `${fileName(scenario)}-${theme}.png`), image.toPNG())
  const info = await win.webContents.executeJavaScript(`JSON.stringify({ scheme: matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light', bg: getComputedStyle(document.body).backgroundColor, size: innerWidth + 'x' + innerHeight })`)
  win.destroy()
  await sleep(500)
  return { ...JSON.parse(info), measured }
}

// closing a window between two shots must not end the run
app.on('window-all-closed', () => undefined)

app.whenReady().then(async () => {
  app.setPath('userData', mkdtempSync(join(process.env.CAPTURE_TMP || tmpdir(), 'hangar6-capture-')))
  mkdirSync(outDir, { recursive: true })
  const lines = []
  let failed = 0
  for (const scenario of SCENARIOS) {
    if (only.length > 0 && !only.includes(scenario.name)) continue
    for (const theme of ['light', 'dark']) {
      try {
        const info = await capture(scenario, theme)
        const ok = info.scheme === theme
        if (!ok) failed++
        lines.push(`${fileName(scenario)}-${theme}.png size=${info.size} scheme=${info.scheme} bg=${info.bg}${ok ? '' : ' MISMATCH'}`)
        for (const m of info.measured) lines.push(`MEASURE ${fileName(scenario)}-${theme} ${m}`)
      } catch (e) {
        failed++
        lines.push(`${scenario.name}-${theme}: FAILED ${e && e.message}`)
      }
    }
  }
  writeFileSync(join(outDir, 'CAPTURE.txt'), lines.join('\n') + '\n')
  console.log(lines.join('\n'))
  app.exit(failed > 0 ? 1 : 0)
})
