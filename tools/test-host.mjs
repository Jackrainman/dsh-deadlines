/**
 * Offline-ish route test for lib/host.js.
 *
 * Runs the Host module without DSH: fabricates IncomingMessage/ServerResponse
 * pairs, so routing, guards, validation and adapter wiring are verified for
 * real. Network-touching cases are opt-in through `--live`; by default only
 * paths that answer before the platform is contacted are exercised.
 *
 *   node tools/test-host.mjs
 *   node tools/test-host.mjs --live     (also creates a real 学习通 QR session)
 */

import { rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { addManual, handle, loadManual, loginMethodsOf, removeManual } from '../lib/host.js'

let passed = 0
let failed = 0

function check(name, condition, detail) {
  if (condition) {
    passed += 1
    console.log(`ok   ${name}`)
  } else {
    failed += 1
    console.log(`FAIL ${name}${detail === undefined ? '' : ` — ${detail}`}`)
  }
}

function request(method, { body, headers = {}, url = '/' } = {}) {
  const payload = body === undefined ? [] : [Buffer.from(JSON.stringify(body))]
  return {
    method,
    url,
    headers: { host: '127.0.0.1:1', ...headers },
    async *[Symbol.asyncIterator]() {
      for (const chunk of payload) yield chunk
    },
  }
}

function response() {
  const state = { status: 0, headers: {}, body: '' }
  return {
    state,
    writeHead(status, headers) {
      state.status = status
      state.headers = headers ?? {}
    },
    end(chunk) {
      state.body = chunk === undefined ? '' : String(chunk)
    },
  }
}

async function call(name, method, options) {
  const res = response()
  const handled = await handle(name, request(method, options), res, {})
  let parsed = null
  try {
    parsed = JSON.parse(res.state.body)
  } catch {
    parsed = null
  }
  return { handled, status: res.state.status, json: parsed }
}

/* ------------------------------------------------------------- pure bits */

check(
  'loginMethodsOf: qr adapter',
  JSON.stringify(loginMethodsOf({ startLogin() {} })) === '["qr"]',
)
check(
  'loginMethodsOf: password only',
  JSON.stringify(loginMethodsOf({ loginPassword() {} })) === '["password"]',
)
check(
  'loginMethodsOf: explicit list is filtered',
  JSON.stringify(loginMethodsOf({ loginMethods: ['sms', 'nope', 'qr'] })) === '["sms","qr"]',
)

/* ---------------------------------------------------------------- routes */

const snapshot = await call('/snapshot', 'GET')
check('snapshot 200', snapshot.status === 200, JSON.stringify(snapshot.json))
check(
  'snapshot lists four platforms',
  Array.isArray(snapshot.json?.platforms) && snapshot.json.platforms.length === 4,
)
check(
  'snapshot reports login methods per platform',
  snapshot.json?.platforms?.every((platform) => Array.isArray(platform.loginMethods)),
  JSON.stringify(snapshot.json?.platforms?.map((platform) => [platform.id, platform.loginMethods])),
)
check(
  'snapshot reports the manual task count',
  typeof snapshot.json?.manualCount === 'number',
  JSON.stringify(snapshot.json?.manualCount),
)
check(
  'snapshot is GET-only',
  (await call('/snapshot', 'POST', { body: {} })).status === 405,
)

check(
  'cross-origin rejected',
  (await call('/refresh', 'POST', { body: {}, headers: { origin: 'https://evil.example' } })).status === 403,
)
check(
  'cross-site fetch rejected',
  (await call('/refresh', 'POST', { body: {}, headers: { 'sec-fetch-site': 'cross-site' } })).status === 403,
)
check(
  'same-origin origin accepted',
  (await call('/config', 'GET', { headers: { origin: 'http://127.0.0.1:1' } })).status === 200,
)

check(
  'unknown platform rejected',
  (await call('/login/start', 'POST', { body: { platform: 'nope' } })).status === 400,
)
check(
  'password without fields rejected',
  (await call('/login/password', 'POST', { body: { platform: 'educoder' } })).status === 400,
)
check(
  'sms send on password-only platform rejected',
  (await call('/login/sms/send', 'POST', { body: { platform: 'educoder', phone: '13800000000' } })).status === 400,
)
check(
  'sms verify on password-only platform rejected',
  (await call('/login/sms/verify', 'POST', { body: { platform: 'educoder', phone: '13800000000', code: '123456' } }))
    .status === 400,
)
check(
  'sms send validates the phone number',
  (await call('/login/sms/send', 'POST', { body: { platform: 'chaoxing', phone: '123' } })).status === 400,
)
check(
  'unknown login session expires',
  (await call('/login/poll', 'POST', { body: { loginId: 'nope' } })).status === 404,
)
check(
  'unknown route is 404',
  (await call('/nope', 'GET')).status === 404,
)

/* ---------------------------------------------------------------- manual */

const manualFile = path.join(tmpdir(), `dsh-deadlines-manual-${process.pid}.json`)
await rm(manualFile, { force: true })
const manualDefault = await addManual({ title: '实验报告 3', deadline: '2026-12-10T23:59:00+08:00' }, { file: manualFile })
check('manual: platform is manual', manualDefault.platform === 'manual', manualDefault.platform)
check('manual: empty subject defaults to 未知', manualDefault.courseName === '未知', manualDefault.courseName)
check('manual: task starts unsubmitted', manualDefault.status === 'unsubmitted', manualDefault.status)
check(
  'manual: deadline is stored as ISO',
  manualDefault.deadline === '2026-12-10T15:59:00.000Z',
  manualDefault.deadline,
)
const manualNamed = await addManual({ title: '课程任务', courseName: '操作系统', deadline: '' }, { file: manualFile })
check('manual: explicit subject is kept', manualNamed.courseName === '操作系统', manualNamed.courseName)
check('manual: empty deadline stays null', manualNamed.deadline === null, String(manualNamed.deadline))
const manualLoaded = await loadManual({ file: manualFile })
check('manual: two tasks are listed', manualLoaded.length === 2, String(manualLoaded.length))
const manualRemoved = await removeManual(manualDefault.id, { file: manualFile })
check('manual: delete removes one task', manualRemoved.removed === true)
check('manual: one task remains', (await loadManual({ file: manualFile })).length === 1)
await rm(manualFile, { force: true })

check(
  'manual add is POST-only',
  (await call('/manual/add', 'GET')).status === 405,
)
check(
  'manual delete is POST-only',
  (await call('/manual/delete', 'GET')).status === 405,
)
check(
  'manual add rejects a missing title',
  (await call('/manual/add', 'POST', { body: { title: '   ' } })).status === 400,
)
check(
  'manual add rejects cross-origin',
  (await call('/manual/add', 'POST', { body: { title: 'x' }, headers: { origin: 'https://evil.example' } })).status === 403,
)

/* -------------------------------------------------------------- ticktick */

const ttStatus = await call('/ticktick/status', 'GET')
check('ticktick status 200', ttStatus.status === 200, JSON.stringify(ttStatus.json))
check(
  'ticktick status reports a boolean connected flag',
  typeof ttStatus.json?.connected === 'boolean',
  JSON.stringify(ttStatus.json),
)
check(
  'ticktick status never echoes the token',
  typeof ttStatus.json?.tokenTail !== 'string' || ttStatus.json.tokenTail.length === 4,
  JSON.stringify(ttStatus.json?.tokenTail),
)
check(
  'ticktick status is GET-only',
  (await call('/ticktick/status', 'POST', { body: {} })).status === 405,
)
check(
  'ticktick push is POST-only',
  (await call('/ticktick/push', 'GET')).status === 405,
)
check(
  'ticktick token rejects an empty token',
  (await call('/ticktick/token', 'POST', { body: {} })).json?.ok === false,
)
check(
  'ticktick token rejects cross-origin',
  (await call('/ticktick/token', 'POST', { body: {}, headers: { origin: 'https://evil.example' } })).status === 403,
)

if (process.argv.includes('--live')) {
  const started = await call('/login/start', 'POST', { body: { platform: 'chaoxing' } })
  check('live: chaoxing qr created', started.status === 200 && typeof started.json?.image === 'string', JSON.stringify(started.json)?.slice(0, 200))
  check('live: chaoxing methods include qr', Array.isArray(started.json?.methods) && started.json.methods.includes('qr'))
  check('live: chaoxing loginId returned', typeof started.json?.loginId === 'string')
  const polled = await call('/login/poll', 'POST', { body: { loginId: started.json?.loginId } })
  check(
    'live: chaoxing poll answers waiting',
    polled.status === 200 && ['waiting', 'scanned', 'expired'].includes(polled.json?.state),
    JSON.stringify(polled.json)?.slice(0, 200),
  )
}

console.log(`\n${passed} passed, ${failed} failed`)
process.exit(failed === 0 ? 0 : 1)
