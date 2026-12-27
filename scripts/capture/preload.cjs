// Screenshot run only: replaces the real bridge by canned answers (no main-process services, no real data).
const { contextBridge } = require('electron')
const { SCENARIOS, common, TOOL } = require('./fixtures.cjs')

const name = (process.argv.find((a) => a.startsWith('--scenario=')) || '').slice('--scenario='.length)
const scenario = SCENARIOS.find((s) => s.name === name)
if (!scenario) throw new Error('unknown scenario ' + name)
const handlers = { ...common(scenario.auth), ...(scenario.over || {}) }
const tools = scenario.tools || [TOOL]

contextBridge.exposeInMainWorld('hangar', {
  invoke: async (channel, payload) => {
    const h = handlers[channel]
    if (!h) return { ok: false, error: { code: 'UNKNOWN_CHANNEL', message: 'no canned answer for ' + channel } }
    try {
      return { ok: true, data: await h(payload) }
    } catch (e) {
      return { ok: false, error: { code: e.code || 'INTERNAL', message: e.message, fields: e.fields } }
    }
  },
  listTools: async () => (typeof tools === 'function' ? tools() : tools),
  on: () => () => undefined
})
