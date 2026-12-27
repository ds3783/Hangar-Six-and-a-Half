// Fixture data and scenarios for the screenshot run. Not shipped (the package contains out/** only).
// Handwritten, marked as such: not real data. Only example.com and 192.0.2.0/24 are used.
// There is one scenario per mockup of docs/design (pages/ and deployment-targets-today/ excluded), named like it:
// "<folder>/<Mockup>". The sample data follows the mockup, so that the two pictures can be compared.
const FP = 'SHA256:47DEQpj8HBSa+/TImW+5JCeuQeRkm5NMpJWG3hSuFU0'
const FP_NEW = 'SHA256:9qLmT2vXbR7cYw0KdE5hNfUoZs8PjA1gViC4tHxMrB6'

// ---------------------------------------------------------------- hosts

const host = (over) => ({
  id: 'h1', name: 'web-1', address: '192.0.2.10', port: 22, user: 'deploy', auth: { type: 'key', keyPath: '/home/operator/.ssh/id_ed25519' },
  hostKeyFingerprint: FP, tags: ['web', 'prod'], secretIsSet: true, useSudo: true, ...over
})
const HOSTS = [
  host(),
  host({ id: 'h2', name: 'web-2', address: '192.0.2.12', tags: ['web'], secretIsSet: false }),
  host({ id: 'h3', name: 'db-1', address: '192.0.2.5', port: 2222, user: 'root', auth: { type: 'password' }, tags: ['database'], jumpHostId: 'h1', useSudo: false }),
  host({ id: 'h4', name: 'edge-1', address: '192.0.2.107', user: 'ops', auth: { type: 'password' }, tags: [], secretIsSet: false, hostKeyFingerprint: '', useSudo: false })
]

const nginx = { kind: 'nginx', precheck: 'nginx -t', reload: 'systemctl reload nginx', status: 'systemctl is-active nginx' }
const shadowsocks = { kind: 'shadowsocks', reload: 'systemctl restart shadowsocks-libev', status: 'systemctl is-active shadowsocks-libev' }
const trojan = { kind: 'trojan', reload: 'systemctl restart trojan', status: 'systemctl is-active trojan' }
const v2ray = { kind: 'v2ray', reload: 'systemctl restart v2ray', status: 'systemctl is-active v2ray' }
const PATH = '/etc/ssl/example/fullchain.pem'

const describe = (services) =>
  ['runs as root (sudo)', `certificate (full chain): ${PATH}`, 'owner: (unchanged)', 'group: (unchanged)']
    .concat(...services.map((s) => [`service ${s.kind}:`, ...(s.precheck ? [`  pre-check: ${s.precheck}`] : []), `  reload or restart: ${s.reload}`, `  status: ${s.status}`, '  TLS check: none']))
    .join('\n')

// ---------------------------------------------------------------- configuration

const CONFIG = {
  wildcardName: '*.example.com', zoneName: 'example.com', zoneId: 'abcdef0123456789', currentCertificateId: '1234567',
  version: 2,
  namecheapAccounts: [{ id: 'main', apiUser: 'operator', userName: 'operator', clientIp: '192.0.2.50', baseUrl: 'https://api.namecheap.com/xml.response' }],
  cloudflareAccounts: [{ id: 'main', baseUrl: 'https://api.cloudflare.com/client/v4' }],
  namecheapAccountId: 'main', cloudflareAccountId: 'main',
  targets: {
    h1: { certPath: PATH, services: [nginx, trojan] },
    h2: { certPath: PATH, services: [nginx, trojan] },
    h3: { certPath: 'ssl/fullchain.pem', owner: 'www data', services: [{ ...nginx, reload: '' }] }
  }
}
const TARGETS = {
  h1: { text: describe([nginx, trojan]), digest: 'd1', confirmed: true },
  h2: { text: describe([nginx, trojan]), digest: 'd2', confirmed: false },
  h3: { text: 'x', digest: 'd3', confirmed: false }
}
const TARGET_WARNINGS = {
  'targets.h3.certPath': 'The path must be absolute',
  'targets.h3.owner': 'Not a valid account name',
  'targets.h3.services.0.reload': 'Required'
}
const SET = { main: { isSet: true } }
const UNSET = { main: { isSet: false } }
const view = (over = {}) => ({ config: CONFIG, targets: TARGETS, warnings: TARGET_WARNINGS, credentials: { namecheap: SET, cloudflare: SET }, ...over })
// the Configuration tab of the mockups has no deployment target and therefore no target warning
const configView = (over = {}) => view({ targets: {}, warnings: {}, config: { ...CONFIG, targets: {} }, ...over })

// ---------------------------------------------------------------- runs

const NAMES = ['csr', 'reissue', 'cname', 'poll', 'download', 'cleanup']
const STEPS = (...statuses) => NAMES.map((name, i) => ({ name, status: statuses[i] }))
const ALL_OK = STEPS('ok', 'ok', 'ok', 'ok', 'ok', 'ok')
const DCV = { hostName: '_3f1c9a7be2d04c58', target: '8d2e6f40b17a4c93.dcv.example.net', fullName: '_3f1c9a7be2d04c58.example.com', createdByRun: true }
const PENDING = { status: 'PENDING', description: 'Waiting for domain control validation' }
const ISSUED = { status: 'ISSUED', description: 'Certificate issued' }
const RUN = (over) => ({
  id: 'abcdef0123456789', state: 'DCV_WRITTEN', startedAt: '2026-12-26T03:04:05Z', updatedAt: '2026-12-26T03:05:05Z',
  oldCertificateId: '1234567', reissueSource: 'current', csr: 'owner', warnings: [], notices: [], executing: false,
  steps: STEPS('ok', 'ok', 'ok', 'waiting', 'pending', 'pending'), dcv: DCV, certStatus: PENDING, ...over
})
const DONE = (over) => RUN({ state: 'DONE', steps: ALL_OK, certStatus: ISSUED, ...over })
const CERTIFICATE = (over) => ({
  version: '20261226T030405Z', certificateId: '1240981', names: ['*.example.com', 'example.com'], notBefore: '2026-12-26T00:00:00Z',
  issuedAt: '2026-12-26T03:04:05Z', notAfter: '2027-07-13T00:00:00Z', targets: ['h1', 'h2', 'h3'], hosts: {}, executing: false, current: false, ...over
})
const ok = (name) => ({ name, status: 'ok' })
const VERIFIED = { status: 'ok', at: 'x', steps: ['become root', 'upload', 'backup', 'swap', 'nginx pre-check', 'nginx reload', 'nginx status'].map(ok) }
const PRECHECK = 'nginx pre-check failed (exit 1): nginx: [emerg] unexpected "}" in /etc/nginx/sites-enabled/example.conf:42'
const FAILED_HOSTS = {
  h1: VERIFIED,
  h2: { status: 'failed', at: 'x', error: PRECHECK, steps: [ok('upload'), ok('backup'), ok('swap'), { name: 'nginx pre-check', status: 'failed', detail: PRECHECK }, ok('restore')] },
  h3: { status: 'ok', at: 'x', tls: 'not checked', steps: ['upload', 'backup', 'swap', 'trojan reload', 'trojan status'].map(ok) }
}
const runState = (run, certificate, over = {}) => ({
  'tool:cert:getRun': () => run,
  'tool:cert:getCertificate': () => certificate || null,
  ...over
})
const currentId = (id, pending) => () => configView({ config: { ...CONFIG, targets: {}, currentCertificateId: id, pendingCertificateId: pending } })

// ---------------------------------------------------------------- logs

const OPERATIONS = [
  { id: 'o1', tool: 'cert', startedAt: '2026-12-27T09:12:40Z' },
  { id: 'o2', tool: 'cert', startedAt: '2026-12-26T20:41:03Z', outcome: 'finished' },
  { id: 'o3', tool: 'cert', startedAt: '2026-12-20T08:15:22Z', outcome: 'stopped' },
  { id: 'o4', tool: 'cert', startedAt: '2026-12-18T19:02:11Z', outcome: 'abandoned' }
]
// a full page, so that "More operations" is offered
const PAGE = OPERATIONS.concat(Array.from({ length: 96 }, (_, i) => ({ id: `p${i}`, tool: 'cert', startedAt: '2026-12-01T00:00:00Z', outcome: 'finished' })))
const line = (time, step, level, message) => ({ ts: `2026-12-20T${time}Z`, step, level, message })
const LINES = [
  line('08:15:22', 'csr', 'info', 'certificate signing request accepted'),
  line('08:15:24', 'reissue', 'info', 'reissue accepted'),
  line('08:15:27', 'cname', 'info', 'validation CNAME in place'),
  line('08:31:27', 'poll', 'warn', 'Namecheap did not answer in time'),
  line('08:47:29', 'poll', 'info', 'certificate issued'),
  line('08:47:31', 'download', 'error', 'the certificate does not match the certificate signing request')
]
// the rest of a full page of lines, so that "More lines" is offered
const LINE_PAGE = LINES.concat(Array.from({ length: 94 }, () => line('08:47:32', 'download', 'info', 'retrying')))

// ---------------------------------------------------------------- common

const UNLOCKED = { state: 'UNLOCKED', idleTimeoutMinutes: 10, secretsExist: true, migrating: false, migrationFailed: 0, migrationFailedFiles: [], upgradeFailed: 0, upgradeFailedItems: [] }
const LOCKED = { ...UNLOCKED, state: 'LOCKED' }
const NO_PASSWORD = { ...UNLOCKED, state: 'NO_PASSWORD', secretsExist: false }
const TOOL = { id: 'cert', title: 'Certificates', status: 'ok' }

const common = (auth) => ({
  'core:auth:status': () => auth,
  'core:hosts:list': () => HOSTS,
  'core:logs:listMonths': () => ['2026-12', '2026-11'],
  'core:logs:listOperations': () => ({ items: PAGE, next: 100 }),
  'core:logs:read': () => ({ items: LINE_PAGE, next: 100 }),
  'tool:cert:getRun': () => null,
  'tool:cert:getCertificate': () => null,
  'tool:cert:getConfig': () => view()
})

const click = (label) => ['click', label]
const type = (label, value) => ['type', label, value]
const wait = (ms) => ['wait', ms]
const fails = (message, code, fields) => () => {
  throw Object.assign(new Error(message), { code, fields })
}
const never = () => new Promise(() => undefined)

// ---------------------------------------------------------------- scenarios
// name, auth status, handler overrides, steps ([click label] | [type label value] | [wait ms] | ...)

const SCENARIOS = []
const add = (name, auth, over, steps, size) => SCENARIOS.push({ name, auth, over, steps, size })

add('set-password/SetPassword', NO_PASSWORD)
add('set-password/SetPasswordShown', NO_PASSWORD, {}, [type('Password', 'hunter-22'), type('Repeat password', 'hunter-22'), click('Show password')])
add('set-password/SetPasswordLength', NO_PASSWORD, {}, [type('Password', 'abcd'), type('Repeat password', 'abcd'), click('Set password')])
add('set-password/SetPasswordMismatch', NO_PASSWORD, {}, [type('Password', 'hunter-22'), type('Repeat password', 'hunter-2'), click('Set password')])
add('set-password/SetPasswordSecrets', { ...NO_PASSWORD, secretsExist: true })
add('set-password/SetPasswordEncrypting', { ...NO_PASSWORD, migrating: true })

add('locked/Locked', LOCKED)
add('locked/LockedWrong', LOCKED, { 'core:auth:unlock': fails('Wrong password', 'WRONG_PASSWORD') }, [type('Password', 'hunter-22'), click('Unlock')])
add('locked/LockedThrottled', { ...LOCKED, retryAfterSeconds: 42 })
add('locked/LockedReset', LOCKED, {}, [click('Forgot the password?')])
add('locked/LockedResetReady', LOCKED, {}, [click('Forgot the password?'), type('Type RESET to confirm', 'RESET')])
add('locked/LockedEncrypting', { ...LOCKED, migrating: true })
add('locked/LockedDamaged', { ...LOCKED, error: 'The credential file is damaged. Unlock is not possible; you can reset (this erases all stored data).' })

const settings = [click('Settings'), ['tab', 'Security']]
add('settings/Security', UNLOCKED, {}, settings)
add('settings/SecurityTimeoutSaved', UNLOCKED, { 'core:auth:setIdleTimeout': () => undefined }, [...settings, type('Lock after this many idle minutes', '15'), click('Save timeout')])
add('settings/SecurityChanged', UNLOCKED, { 'core:auth:changePassword': () => undefined }, [...settings, type('Current password', 'hunter-22'), type('New password', 'hunter-23'), type('Repeat new password', 'hunter-23'), click('Change password')])
add('settings/SecurityErrors', UNLOCKED, { 'core:auth:setIdleTimeout': fails('The timeout must be a whole number from 1 to 60 minutes', 'VALIDATION') }, [...settings, type('Lock after this many idle minutes', '90'), click('Save timeout'), type('New password', 'hunter-22'), type('Repeat new password', 'hunter-2'), click('Change password')])

const logs = [click('Logs'), wait(300)]
const open = ['clickText', '2026-12-20T08:15:22Z']
add('logs/Logs', UNLOCKED, {}, [...logs, open])
add('logs/LogsNoSelection', UNLOCKED, {}, logs)
add('logs/LogsNoLines', UNLOCKED, { 'core:logs:read': () => ({ items: [] }) }, [...logs, ['clickText', '2026-12-27T09:12:40Z']])
add('logs/LogsEmptyMonth', UNLOCKED, { 'core:logs:listMonths': () => ['2026-11'], 'core:logs:listOperations': () => ({ items: [] }) }, logs)
add('logs/LogsNone', UNLOCKED, { 'core:logs:listMonths': () => [] }, logs)
add('logs/LogsError', UNLOCKED, { 'core:logs:listOperations': fails('Log data cannot be read (damaged or altered). A reset erases all data and is the only way to start again.', 'UNREADABLE_FILE') }, logs)

const abandoned = DONE({ state: 'ABANDONED', steps: STEPS('pending', 'pending', 'pending', 'pending', 'pending', 'pending'), certStatus: PENDING })
add('run/RunFirstUse', UNLOCKED, { 'tool:cert:getConfig': currentId('1234567') })
add('run/RunCsrError', UNLOCKED, { 'tool:cert:getConfig': currentId('1234567') }, [['file', 70000], ['textarea', '-----BEGIN CERTIFICATE REQUEST-----\nMIICpDCCAYwCAQAwXzELMAkGA1UEBhMCVVMxEzARBgNVBAgMCkNhbGlmb3JuaWEx\nFjAUBgNVBAcMDVNhbiBGcmFuY2lzY28xDzANBgNVBAoMBkV4YW1wbGU=\n-----END CERTIFICATE REQUEST-----']])
add('run/RunAbandoned', UNLOCKED, runState(abandoned, null, { 'tool:cert:getConfig': currentId('1234567', '1240981') }))
add('run/RunWaiting', UNLOCKED, runState(RUN({ executing: true, steps: STEPS('ok', 'ok', 'ok', 'running', 'pending', 'pending') })))
const notIssued = { step: 'poll', message: 'The certificate was not issued within 60 minutes. The validation CNAME stays in place.' }
add('run/RunTimeout', UNLOCKED, runState(RUN({ waiting: 'timeout', failure: notIssued })))
add('run/RunAbandonAsk', UNLOCKED, runState(RUN({ waiting: 'timeout', failure: notIssued })), [click('Abandon run')])
add('run/RunAmbiguous', UNLOCKED, runState(RUN({ state: 'REISSUE_SENDING', waiting: 'ambiguous', dcv: undefined, certStatus: undefined, steps: STEPS('ok', 'failed', 'pending', 'pending', 'pending', 'pending'), failure: { step: 'reissue', message: 'Namecheap does not show a replacement for the old certificate. Send the reissue again or abandon the run.' } })))
add('run/RunFailedStep', UNLOCKED, runState(RUN({ certStatus: ISSUED, dcv: { ...DCV, createdByRun: false }, steps: STEPS('ok', 'ok', 'ok', 'ok', 'failed', 'pending'), failure: { step: 'download', message: 'the certificate does not list the name *.example.com' } })))
add('run/RunPaused', UNLOCKED, runState(RUN({ reissueSource: 'pending', oldCertificateId: '1240981', dcv: undefined, certStatus: undefined, steps: STEPS('ok', 'ok', 'pending', 'pending', 'pending', 'pending') }), CERTIFICATE({ targets: ['h1'], hosts: { h1: VERIFIED } })))
add('run/RunFinished', UNLOCKED, runState(DONE(), CERTIFICATE(), { 'tool:cert:getConfig': currentId('1240981') }))
add('run/RunDeploying', UNLOCKED, runState(DONE(), CERTIFICATE({ executing: true, hosts: { h1: VERIFIED } }), { 'tool:cert:getConfig': currentId('1240981') }))
add('run/RunDeployFailed', UNLOCKED, runState(DONE(), CERTIFICATE({ hosts: FAILED_HOSTS }), { 'tool:cert:getConfig': currentId('1240981') }))
add('run/RunHostExpanded', UNLOCKED, runState(DONE(), CERTIFICATE({ hosts: FAILED_HOSTS }), { 'tool:cert:getConfig': currentId('1240981') }), [click('web-1: verified'), click('web-2: failed')])
add('run/RunCleanupFailed',UNLOCKED, runState(DONE({
  notices: ['The validation CNAME _3f1c9a7be2d04c58.example.com may remain in zone abcdef0123456789 and must be deleted there.'],
  warnings: ['the certificate also lists the name example.com'],
  dcv: { ...DCV, cleanupError: 'The validation CNAME _3f1c9a7be2d04c58.example.com in zone abcdef0123456789 could not be deleted: Cloudflare did not answer in time. Retry, or delete it in Cloudflare.' }
}), CERTIFICATE(), { 'tool:cert:getConfig': currentId('1240981') }))

// the "Deploy certificate" dialog
const READY = () => view({
  warnings: {},
  targets: Object.fromEntries(Object.entries(TARGETS).map(([id, t]) => [id, { ...t, confirmed: true }]))
})
const deployDialog = (getConfig, certificate = CERTIFICATE(), over = {}) =>
  runState(DONE(), certificate, { 'tool:cert:getConfig': getConfig, ...over })
const pick = [click('Deploy'), wait(300)]
const WINDOW = [1100, 720]
add('run/RunDeploySelect', UNLOCKED, deployDialog(READY), pick, WINDOW)
add('run/RunDeploySelectSome', UNLOCKED, deployDialog(READY, CERTIFICATE({ hosts: FAILED_HOSTS })), [...pick, ['dialogClick', 'Deselect all'], ['check', 'web-2']], WINDOW)
add('run/RunDeploySelectNone', UNLOCKED, deployDialog(READY), [...pick, ['dialogClick', 'Deselect all']], WINDOW)
add('run/RunDeploySelectWarnings', UNLOCKED, deployDialog(() => view()), pick, WINDOW)
add('run/RunDeploySelectNotReady', UNLOCKED, deployDialog(() => view({ targets: Object.fromEntries(Object.entries(TARGETS).map(([id, t]) => [id, { ...t, confirmed: false }])) })), pick, WINDOW)
add('run/RunDeploySelectRefused', UNLOCKED, deployDialog(READY, CERTIFICATE(), { 'tool:cert:deploy': fails('A newer certificate is stored. Deploy that one.', 'STALE_CERTIFICATE') }), [...pick, ['dialogClick', 'Deploy']], WINDOW)
// 20 hosts in the smallest window: the list scrolls and the buttons stay visible (no mockup)
const MANY = Array.from({ length: 20 }, (_, i) => host({ id: `m${i}`, name: `web-${i + 1}`, address: `192.0.2.${20 + i}` }))
const manyView = () => view({
  warnings: {},
  config: { ...CONFIG, targets: Object.fromEntries(MANY.map((h) => [h.id, CONFIG.targets.h1])) },
  targets: Object.fromEntries(MANY.map((h) => [h.id, { ...TARGETS.h1 }]))
})
add('run/RunDeploySelectMany', UNLOCKED, deployDialog(manyView, CERTIFICATE({ targets: MANY.map((h) => h.id) }), { 'core:hosts:list': () => MANY }), pick, [900, 600])
add('run/RunDeploySelectManyRefused', UNLOCKED, deployDialog(manyView, CERTIFICATE({ targets: MANY.map((h) => h.id) }), { 'core:hosts:list': () => MANY, 'tool:cert:deploy': fails('A newer certificate is stored. Deploy that one.', 'STALE_CERTIFICATE') }), [...pick, ['dialogClick', 'Deploy']], [900, 600])

// long validation CNAME values in the smallest window, with sizes read out (no mockup)
const LABEL = 'a'.repeat(63)
const LONG_NAME = `_${'b'.repeat(32)}.${LABEL}.${LABEL}.${'c'.repeat(61)}.example.com`
const LONG_TARGET = `${'d'.repeat(63)}.${'e'.repeat(63)}.dcv.example.net`
const longCname = (createdByRun) => runState(DONE({ dcv: { ...DCV, fullName: LONG_NAME, target: LONG_TARGET, createdByRun } }), CERTIFICATE({ hosts: FAILED_HOSTS }), { 'tool:cert:getConfig': currentId('1240981') })
const measure = [wait(300), ['measure']]
add('run/RunLongCname', UNLOCKED, longCname(true), measure, [900, 600])
add('run/RunLongCnameReused', UNLOCKED, longCname(false), measure, [900, 600])

const config = [['tab', 'Configuration']]
const saveConfig = [...config, click('Save configuration')]
const IPV4 = { 'namecheap.main.clientIp': 'Enter the allowlisted public IPv4 address', zoneId: 'The zone id is 8 to 64 letters and digits' }
const invalid = (over) => ({ ...CONFIG, targets: {}, zoneId: 'abc', namecheapAccounts: [{ ...CONFIG.namecheapAccounts[0], clientIp: '2001:db8::5' }], ...over })
add('configuration/Config', UNLOCKED, { 'tool:cert:getConfig': () => configView() }, config)
add('configuration/ConfigEmptyCredentials', UNLOCKED, { 'tool:cert:getConfig': () => configView({ config: { ...CONFIG, targets: {}, namecheapAccounts: [{ ...CONFIG.namecheapAccounts[0], userName: 'renewer' }] }, credentials: { namecheap: UNSET, cloudflare: UNSET } }) }, [...config, type('Namecheap API key', ['example', 'new', 'value'].join('-')), click('Show password')])
add('configuration/ConfigSaved', UNLOCKED, { 'tool:cert:getConfig': () => configView(), 'tool:cert:setConfig': () => configView({ result: { kept: [], credentials: {} } }) }, saveConfig)
add('configuration/ConfigWarnings', UNLOCKED, { 'tool:cert:getConfig': () => configView(), 'tool:cert:setConfig': () => configView({ config: invalid(), warnings: IPV4, result: { kept: [], credentials: {} } }) }, saveConfig)
add('configuration/ConfigError', UNLOCKED, { 'tool:cert:getConfig': () => configView(), 'tool:cert:setConfig': () => configView({ result: { kept: [], credentials: { cloudflare: { outcome: 'failed', message: 'The credential could not be stored.' } } } }) }, [...config, type('Cloudflare token', ['example', 'token'].join('-')), click('Save configuration')])
add('configuration/ConfigStale', UNLOCKED, { 'tool:cert:getConfig': () => configView(), 'tool:cert:setConfig': fails('The certificate id changed since this page was loaded. Reload the page and enter your changes again.', 'STALE_CONFIG') }, saveConfig)

// ------------------------------------------------ deployment targets

const targets = [['tab', 'Deployment targets']]
// the other pages with a sidebar, long enough to scroll in the smallest window: sizes and keyboard focus (no mockup)
const probe = (name, auth, over, steps, size = [900, 600], actions = [['probe'], ['focusLast']]) => add(`probe/${name}`, auth, over, [...steps, wait(300), ...actions], size)
const HOSTS_20 = Array.from({ length: 20 }, (_, i) => host({ id: `p${i}`, name: `web-${i + 1}`, address: `192.0.2.${20 + i}` }))
probe('Configuration', UNLOCKED, { 'tool:cert:getConfig': () => configView() }, [['tab', 'Configuration']])
probe('DeploymentTargets', UNLOCKED, { 'core:hosts:list': () => HOSTS_20 }, targets)
probe('Settings', UNLOCKED, {}, [click('Settings'), ['tab', 'Security']])
// at 900 x 600 the last control of Settings is already visible: a lower window puts it out of sight
probe('SettingsLow', UNLOCKED, {}, [click('Settings'), ['tab', 'Security']], [900, 300])
probe('Logs', UNLOCKED, {}, [click('Logs'), wait(300), ['clickText', '2026-12-20T08:15:22Z']])
// pages without a sidebar, in the smallest window and in a lower one that they certainly do not fit
for (const [suffix, size] of [['', [900, 600]], ['Low', [900, 300]]]) {
  const only = [['probe']]
  probe(`SetPassword${suffix}`, { ...NO_PASSWORD, secretsExist: true }, {}, [], size, only)
  probe(`Unlock${suffix}`, LOCKED, {}, [], size, only)
  probe(`UnlockReset${suffix}`, LOCKED, {}, [click('Forgot the password?')], size, only)
  probe(`Loading${suffix}`, UNLOCKED, { 'core:auth:status': never }, [], size, only)
  probe(`Error${suffix}`, UNLOCKED, { 'core:auth:status': fails('The lock file cannot be read (damaged or altered).', 'UNREADABLE_FILE') }, [], size, only)
}
const on = (name, over, steps = []) => add(`deployment-targets/${name}`, UNLOCKED, over, [...targets, ...steps])
on('Main', {})
on('Empty', { 'core:hosts:list': () => [] })
on('Loading', { 'core:hosts:list': never })
on('ReadFailure', { 'core:hosts:list': fails('Host data cannot be read (damaged or altered). A reset erases all data and is the only way to start again.', 'UNREADABLE_FILE') })
on('AddHost', { 'core:hosts:create': fails('invalid', 'VALIDATION', { name: 'name must be 1 to 64 characters', port: 'port must be 1 to 65535', keyPath: 'key file path must be absolute' }) }, [
  click('Add host'), type('Address', '192.0.2.20'), type('Port', '70000'), type('User', 'deploy'), type('Key file path', '.ssh/id_ed25519'), click('Save host')
])
on('EditHost', {}, [click('Edit web-1')])
on('EditHostFull', { 'tool:cert:getConfig': () => view({ config: { ...CONFIG, targets: { ...CONFIG.targets, h1: { certPath: PATH, services: [nginx, shadowsocks, trojan, v2ray] } } } }) }, [click('Edit web-1')])
on('Warnings', {}, [click('Edit db-1')])
on('Confirm', {}, [click('Review commands of web-2')])
on('Confirmed', {}, [click('View commands of web-1')])
on('Remove', {}, [click('Remove edge-1')])
on('RemoveRefused', { 'core:hosts:remove': fails('host is the jump host of "db-1"', 'REFUSED') }, [click('Remove web-1'), click('Confirm remove')])
on('HostKeyFirst', { 'core:hosts:probeHostKey': () => ({ fingerprint: FP }) }, [click('Verify edge-1')])
on('HostKeyProbing', { 'core:hosts:probeHostKey': never }, [click('Verify edge-1')])
on('HostKeyChanged', { 'core:hosts:probeHostKey': () => ({ fingerprint: FP_NEW }) }, [click('Verify web-1')])
on('HostKeyConfirmed', { 'core:hosts:probeHostKey': () => ({ fingerprint: FP }), 'core:hosts:confirmHostKey': () => undefined }, [click('Verify web-1'), click('Confirm fingerprint')])
on('HostKeyFailed', { 'core:hosts:probeHostKey': fails('connect ETIMEDOUT 192.0.2.107:22', 'SSH') }, [click('Verify edge-1')])

module.exports = { SCENARIOS, common, TOOL, HOSTS }
