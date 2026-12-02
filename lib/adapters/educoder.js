/** Educoder / 头歌 adapter (account + password only). */

import { createHash } from 'node:crypto'
import { absorb, beijingTime, request, tryJson } from '../http.js'

export const id = 'educoder'
export const name = '头歌'
export const supportsPassword = true

const BASE = 'https://data.educoder.net/api'
const SITE = 'https://www.educoder.net'
const AK = 'e9dd5b4322f9f7d83d009de9bfa100c3'
const SK = '2e3da06ae26ba9f76a5d8d355746f2fe'

const DEADLINE_KEYS = [
  'end_time',
  'endTime',
  'end_at',
  'endAt',
  'end_date',
  'endDate',
  'homework_end_time',
  'deadline',
  'deadline_at',
  'deadline_date',
  'deadlineTime',
  'finish_time',
  'finishTime',
  'expire_time',
  'expireTime',
  'close_time',
  'stop_time',
]

function sign(method, now = Date.now()) {
  const payload = `method=${String(method).toUpperCase()}&ak=${AK}&sk=${SK}&time=${now}`
  return {
    time: String(now),
    signature: createHash('md5').update(Buffer.from(payload, 'utf8').toString('base64'), 'utf8').digest('hex'),
  }
}

async function api(session, method, path, body) {
  if (!path.startsWith('/')) throw new Error(`bad educoder path: ${path}`)
  const { time, signature } = sign(method)
  const headers = {
    'X-EDU-Type': 'pc',
    'X-EDU-Timestamp': time,
    'X-EDU-Signature': signature,
    'Pc-Authorization': session.cookies._educoder_session ?? 'null',
    accept: 'application/json',
    origin: SITE,
    referer: `${SITE}/`,
  }
  if (body !== undefined) headers['content-type'] = 'application/json'
  const response = await request(`${BASE}${path}`, {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
    cookies: session.cookies,
    timeoutMs: 25_000,
  })
  const data = tryJson(response.text)
  if (data === null) throw new Error(`头歌返回非 JSON (HTTP ${response.status})`)
  if (data.status === -102) throw new Error('头歌签名被拒绝，请检查系统时间')
  if (data.status === 401) throw new Error('头歌登录已失效，请重新登录')
  return data
}

export async function loginPassword({ username, password }) {
  const jar = {}
  const { time, signature } = sign('POST')
  const response = await request(`${BASE}/accounts/login.json`, {
    method: 'POST',
    headers: {
      'X-EDU-Type': 'pc',
      'X-EDU-Timestamp': time,
      'X-EDU-Signature': signature,
      'Pc-Authorization': 'null',
      'content-type': 'application/json',
      accept: 'application/json',
      origin: SITE,
      referer: `${SITE}/login`,
    },
    body: JSON.stringify({ login: username, password, autologin: true, tl: null, source: null }),
    timeoutMs: 25_000,
  })
  const data = tryJson(response.text)
  absorb(jar, response.setCookies)
  if (data?.status === -3) throw new Error('头歌账号或密码错误')
  if (data?.status === -4) throw new Error('该头歌账号需要先绑定手机号')
  if (typeof data?.status === 'number' && data.status < 0) {
    throw new Error(`头歌登录失败 (status=${data.status})`)
  }
  if (!jar._educoder_session) throw new Error('头歌登录成功但没有下发会话 Cookie')
  return { cookies: jar, account: String(data?.login ?? username) }
}

export async function verify(session) {
  try {
    const data = await api(session, 'GET', `/courses.json?page=1&limit=5&order=mine&search=&zzud=${encodeURIComponent(session.account ?? '')}`)
    if (!Array.isArray(data.courses)) return { ok: false, reason: '头歌课程列表结构异常' }
    return { ok: true }
  } catch (error) {
    return { ok: false, reason: error.message }
  }
}

export async function fetchAll({ cookies, account = '', now = new Date() }) {
  const session = { cookies, account }
  const list = await api(
    session,
    'GET',
    `/courses.json?page=1&limit=100&order=mine&search=&zzud=${encodeURIComponent(account)}`,
  )
  const courses = Array.isArray(list.courses) ? list.courses : []
  const assignments = []
  const seen = new Set()

  for (const course of courses) {
    const identifier = course?.identifier
    if (!identifier) continue
    let data
    try {
      data = await api(
        session,
        'GET',
        `/courses/${encodeURIComponent(identifier)}/homework_commons.json?limit=100&status=0&id=${encodeURIComponent(identifier)}&type=4&order=0&zzud=${encodeURIComponent(account)}`,
      )
    } catch (error) {
      if (String(error.message).includes('登录已失效')) throw error
      continue
    }
    const homeworks = Array.isArray(data.homeworks) ? data.homeworks : []
    for (const homework of homeworks) {
      const homeworkId = String(homework.homework_id ?? '')
      if (homeworkId === '' || seen.has(homeworkId)) continue
      seen.add(homeworkId)
      const total = Number(homework.game_count ?? homework.challenge_count ?? homework.challenges_count ?? 0)
      const finished = Number(
        homework.finished_game_count ?? homework.finished_challenge_count ?? homework.finished_count ?? 0,
      )
      const deadline = deadlineOf(homework)
      if (deadline.value !== null && deadline.value.getTime() < now.getTime() - 30 * 86_400_000) continue
      assignments.push({
        id: `educoder:${homeworkId}`,
        platform: id,
        courseName: String(course.name ?? course.course_name ?? ''),
        title: String(homework.name ?? homework.homework_name ?? '').replace(/\s+/g, ' ').trim(),
        deadline: deadline.value === null ? null : deadline.value.toISOString(),
        deadlineSource: deadline.value === null ? 'unknown' : 'platform_exact',
        deadlineRaw: deadline.raw,
        status:
          total > 0 ? (finished >= total ? 'submitted' : 'unsubmitted') : mapStatusText(homework.status),
        detailUrl: `${SITE}/tasks/${homeworkId}`,
        kind: 'exercise',
      })
    }
  }
  return { assignments }
}

/**
 * The actionable deadline is the later of the normal end and the late
 * submission window ("补交中" homework stays open past `end_time`).
 */
function deadlineOf(item) {
  const normal = pickDate(item, ['end_time', 'endTime', 'end_at', 'endAt', 'end_date', 'endDate', 'homework_end_time'])
  const late = pickDate(item, ['late_time', 'lateTime', 'late_at', 'lateEndTime'])
  if (normal === null && late === null) return fallbackDeadline(item)
  if (normal === null) return late
  if (late === null) return normal
  return late.value.getTime() > normal.value.getTime() ? late : normal
}

function pickDate(item, keys) {
  for (const key of keys) {
    const raw = item?.[key]
    if (raw === undefined || raw === null || raw === '') continue
    if (String(raw).trim() === '--') continue
    const value = toDate(raw)
    if (value === null) continue
    return { value, raw: String(raw) }
  }
  return null
}

function fallbackDeadline(item) {
  for (const key of DEADLINE_KEYS) {
    const raw = item?.[key]
    if (raw === undefined || raw === null || raw === '') continue
    if (String(raw).trim() === '--') continue
    const value = toDate(raw)
    if (value === null) continue
    return { value, raw: String(raw) }
  }
  return { value: null, raw: '' }
}

function mapStatusText(status) {
  const text = Array.isArray(status) ? status.join(' ') : String(status ?? '')
  if (/已完成|已通过|已提交/.test(text)) return 'submitted'
  if (/未提交|未开始|进行中|提交中|补交中/.test(text)) return 'unsubmitted'
  return 'unknown'
}

function toDate(raw) {
  if (typeof raw === 'number' || /^\d{9,13}$/.test(String(raw))) {
    const value = String(raw)
    const ms = value.length === 10 ? Number(value) * 1000 : Number(value)
    const date = new Date(ms)
    return Number.isNaN(date.getTime()) ? null : date
  }
  const text = String(raw).trim()
  let normalized = text.includes('T') ? text : text.replace(' ', 'T')
  if (!/\d{2}:\d{2}/.test(normalized)) normalized += 'T00:00:00'
  if (!/(?:Z|[+-]\d{2}:?\d{2})$/.test(normalized)) normalized += '+08:00'
  const parsed = Date.parse(normalized)
  return Number.isNaN(parsed) ? null : new Date(parsed)
}
