/**
 * dsh-deadlines — Host routes and state.
 *
 * Loaded by index.js through a cache-busting dynamic import, so a change here
 * reaches the running DSH on the next request without restarting it. Keep the
 * module free of long-lived state that index.js owns (the scheduler timer).
 */

import { chmod, mkdir, readFile, rename, stat, writeFile } from 'node:fs/promises'
import { homedir } from 'node:os'
import path from 'node:path'
import { randomUUID } from 'node:crypto'

const DATA_DIR = path.join(homedir(), '.dsh', 'storages', 'dsh-deadlines')
const SESSIONS_FILE = path.join(DATA_DIR, 'sessions.json')
const SNAPSHOT_FILE = path.join(DATA_DIR, 'snapshot.json')
const MANUAL_FILE = path.join(DATA_DIR, 'manual.json')

const ADAPTER_FILES = {
  chaoxing: './adapters/chaoxing.js',
  yuketang: './adapters/yuketang.js',
  zhihuishu: './adapters/zhihuishu.js',
  educoder: './adapters/educoder.js',
}

export const PLATFORM_NAMES = {
  chaoxing: '学习通',
  yuketang: '雨课堂',
  zhihuishu: '智慧树',
  educoder: '头歌',
}

let adaptersCache = null
let adaptersStamp = ''
const loginStates = new Map()
let refreshing = null

let ticktickCache = null
let ticktickStamp = ''

const LOGIN_STATE_TTL = 5 * 60_000
const SMS_STATES = new Map()

/* --------------------------------------------------------------- adapters */

async function adapterStamp() {
  const parts = []
  for (const file of Object.values(ADAPTER_FILES)) {
    try {
      const info = await stat(new URL(file, import.meta.url))
      parts.push(`${info.mtimeMs}`)
    } catch {
      parts.push('0')
    }
  }
  return parts.join('.')
}

/** Loaded through a cache-busting URL for the same reason as adapters. */
async function ticktickModule() {
  let stamp = '0'
  try {
    stamp = String((await stat(new URL('./ticktick.js', import.meta.url))).mtimeMs)
  } catch {
    // The import below reports a missing file.
  }
  if (ticktickCache !== null && ticktickStamp === stamp) return ticktickCache
  ticktickCache = await import(new URL(`./ticktick.js?v=${stamp}`, import.meta.url).href)
  ticktickStamp = stamp
  return ticktickCache
}

export async function adapters(config) {
  const stamp = config.devReload === true ? `${Date.now()}` : await adapterStamp()
  if (adaptersCache !== null && stamp === adaptersStamp) return adaptersCache
  const bust = `?v=${stamp}`
  const mods = {}
  for (const [id, file] of Object.entries(ADAPTER_FILES)) {
    mods[id] = await import(new URL(`${file}${bust}`, import.meta.url).href)
  }
  adaptersCache = mods
  adaptersStamp = stamp
  return mods
}

/** Which login methods a platform offers, in the order the dialog lists them. */
export function loginMethodsOf(adapter) {
  if (Array.isArray(adapter?.loginMethods)) {
    return adapter.loginMethods.filter((method) => ['qr', 'password', 'sms'].includes(method))
  }
  const methods = []
  if (typeof adapter?.startLogin === 'function') methods.push('qr')
  if (typeof adapter?.loginPassword === 'function') methods.push('password')
  if (typeof adapter?.loginSms === 'function') methods.push('sms')
  return methods
}

/* --------------------------------------------------------------- storage */

async function ensureDir() {
  await mkdir(DATA_DIR, { recursive: true })
}

async function readJsonFile(file, fallback) {
  try {
    return JSON.parse(await readFile(file, 'utf8'))
  } catch {
    return fallback
  }
}

async function writeJsonFile(file, value) {
  await ensureDir()
  const temp = `${file}.tmp`
  await writeFile(temp, JSON.stringify(value, null, 2), { encoding: 'utf8', mode: 0o600 })
  try {
    await chmod(temp, 0o600)
  } catch {
    // Windows ACLs ignore POSIX modes; the profile directory is still user-only.
  }
  await rename(temp, file)
}

export async function loadSessions() {
  const data = await readJsonFile(SESSIONS_FILE, {})
  return data !== null && typeof data === 'object' ? data : {}
}

async function saveSession(platform, session) {
  const sessions = await loadSessions()
  sessions[platform] = session
  await writeJsonFile(SESSIONS_FILE, sessions)
}

async function dropSession(platform) {
  const sessions = await loadSessions()
  delete sessions[platform]
  await writeJsonFile(SESSIONS_FILE, sessions)
}

export async function loadSnapshot() {
  const data = await readJsonFile(SNAPSHOT_FILE, null)
  if (data === null || typeof data !== 'object') {
    return { generatedAt: null, platforms: {}, assignments: [] }
  }
  return {
    generatedAt: data.generatedAt ?? null,
    platforms: data.platforms ?? {},
    assignments: Array.isArray(data.assignments) ? data.assignments : [],
  }
}

/* ---------------------------------------------------------------- manual */

/**
 * 手动任务只存在本机，和四个平台互不影响：
 * - 刷新平台时不会被删（它不在 snapshot.json 里，读取时再合并）；
 * - 截止时间可空，空时归到「截止时间未知」；
 * - 科目不填统一存成「未知」。
 */
function manualAssignment(record) {
  const rawDeadline =
    typeof record?.deadline === 'string' && record.deadline !== '' ? record.deadline : null
  const deadline = rawDeadline !== null && Number.isFinite(Date.parse(rawDeadline)) ? rawDeadline : null
  return {
    id: String(record?.id ?? ''),
    platform: 'manual',
    courseName: String(record?.courseName ?? '').trim() || '未知',
    title: String(record?.title ?? '').trim(),
    deadline,
    deadlineSource: deadline === null ? 'unknown' : 'manual',
    status: 'unsubmitted',
    kind: 'manual',
    detailUrl: '',
  }
}

async function readManualRecords(file) {
  const data = await readJsonFile(file, [])
  return Array.isArray(data) ? data : []
}

async function writeManualRecords(file, records) {
  await mkdir(path.dirname(file), { recursive: true })
  const temp = `${file}.tmp`
  await writeFile(temp, JSON.stringify(records, null, 2), { encoding: 'utf8', mode: 0o600 })
  try {
    await chmod(temp, 0o600)
  } catch {
    // Windows 忽略 POSIX mode；目录本身已限制为当前用户。
  }
  await rename(temp, file)
}

export async function loadManual(options = {}) {
  const records = await readManualRecords(options.file ?? MANUAL_FILE)
  return records.map(manualAssignment).filter((item) => item.id !== '' && item.title !== '')
}

export async function addManual(input, options = {}) {
  const title = String(input?.title ?? '').trim()
  if (title === '') throw new Error('请填写任务标题')
  if (title.length > 200) throw new Error('任务标题不能超过 200 个字')
  const courseName = String(input?.courseName ?? '').trim() || '未知'
  let deadline = null
  if (input?.deadline !== undefined && input?.deadline !== null && String(input.deadline).trim() !== '') {
    const date = new Date(String(input.deadline))
    if (Number.isNaN(date.getTime())) throw new Error('截止时间格式不正确')
    deadline = date.toISOString()
  }
  const record = {
    id: `manual:${randomUUID()}`,
    title,
    courseName: courseName.slice(0, 80),
    deadline,
    createdAt: new Date().toISOString(),
  }
  const file = options.file ?? MANUAL_FILE
  const records = await readManualRecords(file)
  records.push(record)
  await writeManualRecords(file, records)
  return manualAssignment(record)
}

export async function removeManual(id, options = {}) {
  const target = String(id ?? '')
  const file = options.file ?? MANUAL_FILE
  const records = await readManualRecords(file)
  const next = records.filter((record) => String(record?.id ?? '') !== target)
  if (next.length === records.length) return { removed: false }
  await writeManualRecords(file, next)
  return { removed: true }
}

/* -------------------------------------------------------------- refresh */

export function errorOf(error) {
  return error instanceof Error ? error.message : String(error)
}

function needsLogin(message) {
  return /登录已失效|重新登录|请登录|401|未登录/.test(String(message))
}

export async function refresh(config, options = {}) {
  if (refreshing !== null) {
    // A concurrent caller asked for specific platforms: wait, then do its own pass.
    const running = refreshing
    await running.catch(() => {})
    if (options.platforms === undefined) return running
  }
  refreshing = (async () => {
    const mods = await adapters(config)
    const sessions = await loadSessions()
    const snapshot = await loadSnapshot()
    const now = new Date()
    const targets = Object.keys(mods).filter((id) => !(config.disabled ?? []).includes(id))

    await Promise.all(
      targets.map(async (platform) => {
        if (options.platforms !== undefined && !options.platforms.includes(platform)) return
        const adapter = mods[platform]
        const session = sessions[platform]
        const previous = snapshot.platforms[platform] ?? {}
        if (!session?.cookies) {
          snapshot.platforms[platform] = {
            ...previous,
            state: 'disconnected',
            error: null,
            count: 0,
            warning: null,
          }
          snapshot.assignments = snapshot.assignments.filter((item) => item.platform !== platform)
          return
        }
        try {
          const baseUrl = platform === 'yuketang' ? config.yuketangBaseUrl : undefined
          const result = await adapter.fetchAll({
            cookies: session.cookies,
            account: session.account,
            baseUrl,
            now,
          })
          const assignments = Array.isArray(result.assignments) ? result.assignments : []
          snapshot.platforms[platform] = {
            state: 'ok',
            at: now.toISOString(),
            error: null,
            warning: result.warning ?? null,
            count: assignments.length,
          }
          const keep = snapshot.assignments.filter((item) => item.platform !== platform)
          snapshot.assignments = [...keep, ...assignments]
        } catch (error) {
          const message = errorOf(error)
          snapshot.platforms[platform] = {
            ...previous,
            state: needsLogin(message) ? 'needs_login' : 'error',
            error: message,
            at: previous.at ?? null,
            count: snapshot.assignments.filter((item) => item.platform === platform).length,
          }
        }
      }),
    )

    snapshot.assignments = sortAssignments(snapshot.assignments)
    snapshot.generatedAt = new Date().toISOString()
    await writeJsonFile(SNAPSHOT_FILE, snapshot)
    return snapshot
  })().finally(() => {
    refreshing = null
  })
  return refreshing
}

/**
 * A refresh that started before the session existed cannot see the new login;
 * wait for it, then fetch that platform again so the page has data immediately.
 */
export async function refreshAfterLogin(config, platform) {
  if (refreshing !== null) {
    try {
      await refreshing
    } catch {
      /* the follow-up refresh reports its own error */
    }
  }
  return refresh(config, { platforms: [platform] })
}

export function sortAssignments(assignments) {
  return [...assignments].sort((left, right) => {
    const a = left.deadline === null ? Number.MAX_SAFE_INTEGER : Date.parse(left.deadline)
    const b = right.deadline === null ? Number.MAX_SAFE_INTEGER : Date.parse(right.deadline)
    return a - b
  })
}

/* ---------------------------------------------------------------- routes */

/**
 * @param {string} name route name after `/dsh-deadlines/api`
 * @param {object} settings plugin config
 * @returns {Promise<boolean>} whether the request was handled
 */
export async function handle(name, request, response, settings) {
  switch (name) {
    case '/snapshot':
      return snapshotRoute(request, response)
    case '/refresh':
      return refreshRoute(request, response, settings)
    case '/login/start':
      return loginStart(request, response, settings)
    case '/login/poll':
      return loginPoll(request, response, settings)
    case '/login/password':
      return loginPassword(request, response, settings)
    case '/login/sms/send':
      return smsSend(request, response, settings)
    case '/login/sms/verify':
      return smsVerify(request, response, settings)
    case '/logout':
      return logout(request, response)
    case '/manual/add':
      return manualAdd(request, response)
    case '/manual/delete':
      return manualDelete(request, response)
    case '/ticktick/status':
      return ticktickStatus(request, response)
    case '/ticktick/token':
      return ticktickToken(request, response)
    case '/ticktick/push':
      return ticktickPush(request, response)
    case '/config':
      return configRoute(request, response, settings)
    default:
      json(response, 404, { ok: false, error: 'not-found' })
      return true
  }
}

async function snapshotRoute(request, response) {
  if (!guard(request, response)) return true
  const [sessions, snapshot, manual] = await Promise.all([loadSessions(), loadSnapshot(), loadManual()])
  let mods = {}
  try {
    mods = await adapters({})
  } catch {
    mods = {}
  }
  const platformAssignments = snapshot.assignments.filter((item) => item.platform !== 'manual')
  json(response, 200, {
    generatedAt: snapshot.generatedAt,
    now: new Date().toISOString(),
    manualCount: manual.length,
    platforms: Object.keys(PLATFORM_NAMES).map((platform) => {
      const session = sessions[platform]
      return {
        id: platform,
        name: PLATFORM_NAMES[platform],
        hasSession: Boolean(session?.cookies),
        account: session?.account ?? null,
        loginMethods: loginMethodsOf(mods[platform]),
        loginNote: mods[platform]?.loginNote ?? null,
        smsSend: mods[platform]?.smsSend !== false,
        state: snapshot.platforms[platform]?.state ?? (session?.cookies ? 'idle' : 'disconnected'),
        error: snapshot.platforms[platform]?.error ?? null,
        warning: snapshot.platforms[platform]?.warning ?? null,
        at: snapshot.platforms[platform]?.at ?? null,
        count: snapshot.platforms[platform]?.count ?? 0,
      }
    }),
    assignments: sortAssignments([...platformAssignments, ...manual]),
  })
  return true
}

async function refreshRoute(request, response, settings) {
  if (!guard(request, response, { write: true })) return true
  const body = await readJson(request).catch(() => ({}))
  const platforms = Array.isArray(body?.platforms) ? body.platforms : undefined
  try {
    const snapshot = await refresh(settings, { platforms })
    json(response, 200, { ok: true, generatedAt: snapshot.generatedAt })
  } catch (error) {
    json(response, 500, { ok: false, error: errorOf(error) })
  }
  return true
}

async function loginStart(request, response, settings) {
  if (!guard(request, response, { write: true })) return true
  const body = await readJson(request).catch(() => ({}))
  const platform = String(body?.platform ?? '')
  if (!(platform in PLATFORM_NAMES)) return json(response, 400, { ok: false, error: '未知平台' }), true
  const mods = await adapters(settings)
  const adapter = mods[platform]
  const methods = loginMethodsOf(adapter)
  const payload = {
    ok: true,
    platform,
    name: PLATFORM_NAMES[platform],
    methods,
  }
  if (!methods.includes('qr') || typeof adapter.startLogin !== 'function') {
    return json(response, 200, payload), true
  }
  try {
    const baseUrl = platform === 'yuketang' ? settings.yuketangBaseUrl : undefined
    const state = await adapter.startLogin({ baseUrl })
    const loginId = randomUUID()
    loginStates.set(loginId, { platform, state, createdAt: Date.now() })
    json(response, 200, { ...payload, loginId, image: state.image })
  } catch (error) {
    json(response, 500, { ...payload, ok: false, error: errorOf(error) })
  }
  return true
}

async function loginPoll(request, response, settings) {
  if (!guard(request, response, { write: true })) return true
  const body = await readJson(request).catch(() => ({}))
  const loginId = String(body?.loginId ?? '')
  const entry = loginStates.get(loginId)
  if (entry === undefined) {
    json(response, 404, { ok: false, state: 'expired', error: '登录会话已过期' })
    return true
  }
  if (Date.now() - entry.createdAt > LOGIN_STATE_TTL) {
    loginStates.delete(loginId)
    json(response, 200, { ok: true, state: 'expired', error: '二维码已过期，请刷新' })
    return true
  }
  const mods = await adapters(settings)
  const adapter = mods[entry.platform]
  try {
    const baseUrl = entry.platform === 'yuketang' ? settings.yuketangBaseUrl : undefined
    const result = await adapter.pollLogin(entry.state, { baseUrl })
    if (result.state === 'ok') {
      await saveSession(entry.platform, {
        cookies: result.cookies,
        account: result.account ?? null,
        at: new Date().toISOString(),
      })
      loginStates.delete(loginId)
      await refreshAfterLogin(settings, entry.platform).catch(() => {})
    }
    if (result.state === 'expired' || result.state === 'canceled' || result.state === 'error') {
      loginStates.delete(loginId)
    }
    json(response, 200, { ok: true, ...result })
  } catch (error) {
    loginStates.delete(loginId)
    json(response, 200, { ok: false, state: 'error', error: errorOf(error) })
  }
  return true
}

async function loginPassword(request, response, settings) {
  if (!guard(request, response, { write: true })) return true
  const body = await readJson(request).catch(() => ({}))
  const platform = String(body?.platform ?? '')
  const mods = await adapters(settings)
  const adapter = mods[platform]
  if (adapter === undefined || typeof adapter.loginPassword !== 'function') {
    return json(response, 400, { ok: false, error: '该平台不支持账号密码登录' }), true
  }
  const username = String(body?.username ?? '').trim()
  const password = String(body?.password ?? '')
  if (username === '' || password === '') {
    return json(response, 400, { ok: false, error: '请填写账号和密码' }), true
  }
  try {
    const result = await adapter.loginPassword({ username, password, settings })
    await saveSession(platform, {
      cookies: result.cookies,
      account: result.account ?? username,
      at: new Date().toISOString(),
    })
    await refreshAfterLogin(settings, platform).catch(() => {})
    json(response, 200, { ok: true })
  } catch (error) {
    json(response, 200, { ok: false, error: errorOf(error) })
  }
  return true
}

async function smsSend(request, response, settings) {
  if (!guard(request, response, { write: true })) return true
  const body = await readJson(request).catch(() => ({}))
  const platform = String(body?.platform ?? '')
  const phone = String(body?.phone ?? '').trim()
  const mods = await adapters(settings)
  const adapter = mods[platform]
  if (adapter === undefined || typeof adapter.sendSmsCode !== 'function') {
    return json(response, 400, { ok: false, error: '该平台暂不支持短信验证码登录' }), true
  }
  if (!/^1[3-9]\d{9}$/.test(phone)) {
    return json(response, 400, { ok: false, error: '请输入 11 位手机号' }), true
  }
  const key = `${platform}:${phone}`
  const previous = SMS_STATES.get(key)
  if (previous !== undefined && Date.now() - previous.at < (previous.cooldown ?? 60_000)) {
    return json(response, 429, {
      ok: false,
      error: `请 ${Math.ceil((previous.cooldown ?? 60_000) / 1000 - (Date.now() - previous.at) / 1000)} 秒后再试`,
    }), true
  }
  try {
    const result = await adapter.sendSmsCode({ phone, settings })
    SMS_STATES.set(key, { at: Date.now(), cooldown: result?.cooldown ?? 60_000 })
    json(response, 200, { ok: true, cooldown: result?.cooldown ?? 60_000 })
  } catch (error) {
    json(response, 200, { ok: false, error: errorOf(error) })
  }
  return true
}

async function smsVerify(request, response, settings) {
  if (!guard(request, response, { write: true })) return true
  const body = await readJson(request).catch(() => ({}))
  const platform = String(body?.platform ?? '')
  const phone = String(body?.phone ?? '').trim()
  const code = String(body?.code ?? '').trim()
  const mods = await adapters(settings)
  const adapter = mods[platform]
  if (adapter === undefined || typeof adapter.loginSms !== 'function') {
    return json(response, 400, { ok: false, error: '该平台暂不支持短信验证码登录' }), true
  }
  if (!/^1[3-9]\d{9}$/.test(phone) || !/^\d{4,6}$/.test(code)) {
    return json(response, 400, { ok: false, error: '请填写手机号和验证码' }), true
  }
  try {
    const result = await adapter.loginSms({ phone, code, settings })
    await saveSession(platform, {
      cookies: result.cookies,
      account: result.account ?? phone,
      at: new Date().toISOString(),
    })
    await refreshAfterLogin(settings, platform).catch(() => {})
    json(response, 200, { ok: true })
  } catch (error) {
    json(response, 200, { ok: false, error: errorOf(error) })
  }
  return true
}

async function logout(request, response) {
  if (!guard(request, response, { write: true })) return true
  const body = await readJson(request).catch(() => ({}))
  const platform = String(body?.platform ?? '')
  if (!(platform in PLATFORM_NAMES)) {
    json(response, 400, { ok: false, error: '未知平台' })
    return true
  }
  await dropSession(platform)
  const snapshot = await loadSnapshot()
  snapshot.assignments = snapshot.assignments.filter((item) => item.platform !== platform)
  delete snapshot.platforms[platform]
  await writeJsonFile(SNAPSHOT_FILE, snapshot)
  json(response, 200, { ok: true })
  return true
}

async function manualAdd(request, response) {
  if (!guard(request, response, { write: true })) return true
  const body = await readJson(request).catch(() => ({}))
  try {
    const assignment = await addManual(body)
    json(response, 200, { ok: true, assignment })
  } catch (error) {
    json(response, 400, { ok: false, error: errorOf(error) })
  }
  return true
}

async function manualDelete(request, response) {
  if (!guard(request, response, { write: true })) return true
  const body = await readJson(request).catch(() => ({}))
  const result = await removeManual(body?.id)
  json(response, 200, { ok: true, ...result })
  return true
}

async function configRoute(request, response, settings) {
  if (!guard(request, response)) return true
  json(response, 200, {
    ok: true,
    refreshMinutes: settings.refreshMinutes,
    yuketangBaseUrl: settings.yuketangBaseUrl,
    dataDir: DATA_DIR,
  })
  return true
}

/* ------------------------------------------------------------- ticktick */

async function ticktickStatus(request, response) {
  if (!guard(request, response)) return true
  try {
    const mod = await ticktickModule()
    json(response, 200, await mod.status())
  } catch (error) {
    json(response, 200, { ok: false, connected: false, error: errorOf(error) })
  }
  return true
}

async function ticktickToken(request, response) {
  if (!guard(request, response, { write: true })) return true
  const body = await readJson(request).catch(() => ({}))
  const mod = await ticktickModule()
  try {
    const result =
      body?.clear === true
        ? await mod.clearToken()
        : await mod.saveToken({ token: body?.token, region: body?.region })
    json(response, 200, { ...result, ok: true })
  } catch (error) {
    json(response, 200, { ok: false, connected: false, error: errorOf(error) })
  }
  return true
}

async function ticktickPush(request, response) {
  if (!guard(request, response, { write: true })) return true
  const body = await readJson(request).catch(() => ({}))
  const mod = await ticktickModule()
  const [snapshot, manual] = await Promise.all([loadSnapshot(), loadManual()])
  const platforms = Array.isArray(body?.platforms) ? body.platforms : null
  const all = [...snapshot.assignments.filter((item) => item.platform !== 'manual'), ...manual]
  const assignments =
    platforms === null ? all : all.filter((item) => platforms.includes(item.platform))
  try {
    json(response, 200, { ...(await mod.push(assignments)), ok: true })
  } catch (error) {
    json(response, 200, { ok: false, error: errorOf(error) })
  }
  return true
}

/* --------------------------------------------------------------- helpers */

function guard(request, response, options = {}) {
  const origin = request.headers.origin
  const host = request.headers.host
  if (origin !== undefined && origin !== '') {
    try {
      if (new URL(origin).host !== host) {
        json(response, 403, { ok: false, error: 'cross-origin' })
        return false
      }
    } catch {
      json(response, 403, { ok: false, error: 'bad-origin' })
      return false
    }
  }
  const site = request.headers['sec-fetch-site']
  if (site !== undefined && site !== '' && site !== 'same-origin' && site !== 'none') {
    json(response, 403, { ok: false, error: 'cross-site' })
    return false
  }
  if (options.write === true && request.method !== 'POST') {
    json(response, 405, { ok: false, error: 'method-not-allowed' })
    return false
  }
  if (options.write !== true && request.method !== 'GET' && request.method !== 'HEAD') {
    json(response, 405, { ok: false, error: 'method-not-allowed' })
    return false
  }
  return true
}

function json(response, status, body) {
  response.writeHead(status, {
    'content-type': 'application/json; charset=utf-8',
    'cache-control': 'no-store',
  })
  response.end(JSON.stringify(body))
}

async function readJson(request) {
  const chunks = []
  let size = 0
  for await (const chunk of request) {
    size += chunk.length
    if (size > 1_000_000) throw new Error('body too large')
    chunks.push(chunk)
  }
  if (chunks.length === 0) return {}
  return JSON.parse(Buffer.concat(chunks).toString('utf8'))
}
