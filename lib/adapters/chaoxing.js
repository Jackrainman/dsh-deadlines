/** Chaoxing / 学习通 adapter. */

import { absorb, beijingTime, formBody, request, tryJson } from '../http.js'

const PASSPORT = 'https://passport2.chaoxing.com'
const API = 'https://mooc1-api.chaoxing.com'
const LOGIN_PAGE = 'https://v1.chaoxing.com/backSchool/toLogin?source=num8'

import { createCipheriv } from 'node:crypto'

export const id = 'chaoxing'
export const name = '学习通'

/** QR, phone + password, and phone + SMS code (the code comes from the app). */
export const loginMethods = ['qr', 'password', 'sms']
/** Sending the SMS needs Chaoxing's click captcha, which only a human can pass. */
export const smsSend = false
export const loginNote = '学习通的「获取验证码」需要人机校验，请先在 App 里收到验证码再填进来。'

const PASSPORT_LOGIN = `${PASSPORT}/login?fid=&refer=http%3A%2F%2Fi.chaoxing.com`
const AES_KEY = Buffer.from('u2oh6Vu^HWe4_AES', 'utf8')

export function seal(plain) {
  const cipher = createCipheriv('aes-128-cbc', AES_KEY, AES_KEY)
  return Buffer.concat([cipher.update(String(plain), 'utf8'), cipher.final()]).toString('base64')
}

function loginError(message, extra) {
  const text = String(message ?? '')
  if (text.includes('冻结')) return new Error('密码错误次数过多，学习通已冻结 15 分钟，请稍后再试')
  if (text.includes('用户名或密码错误')) return new Error('学习通手机号或密码错误')
  if (text.includes('验证码错误')) return new Error('验证码错误或已过期，请重新获取')
  if (text.includes('参数为空')) return new Error(extra ?? '请把手机号和密码（或验证码）填写完整')
  if (text.includes('人机校验') || text.includes('验证串为空') || text.includes('验证失败')) {
    return new Error('学习通要求人机校验，请改用扫码登录')
  }
  return new Error(text === '' ? '学习通登录失败' : text)
}

/**
 * 手机号 + 密码。Chaoxing 不签 RSA：两端都用固定的 AES key，失败 6 次会冻结 15 分钟，
 * 所以这里的任何失败都直接抛给用户，不在适配器里重试。
 */
export async function loginPassword({ username, password }) {
  const jar = {}
  const page = await request(PASSPORT_LOGIN, { cookies: jar })
  absorb(jar, page.setCookies)
  if (hiddenValue(page.text, 'needVcode') === '1') {
    throw new Error('学习通要求人机校验，请改用扫码登录')
  }
  const response = await request(`${PASSPORT}/fanyalogin`, {
    method: 'POST',
    headers: {
      'content-type': 'application/x-www-form-urlencoded; charset=UTF-8',
      'x-requested-with': 'XMLHttpRequest',
      origin: PASSPORT,
      referer: PASSPORT_LOGIN,
    },
    body: formBody({
      fid: '-1',
      uname: seal(username),
      password: seal(password),
      refer: 'http%3A%2F%2Fi.chaoxing.com',
      t: 'true',
      forbidotherlogin: '0',
      validate: '',
      doubleFactorLogin: '0',
      independentId: '0',
      independentNameId: '0',
    }),
    cookies: jar,
  })
  absorb(jar, response.setCookies)
  const data = tryJson(response.text)
  if (data === null) throw new Error('学习通返回了非 JSON（可能触发安全校验），请改用扫码登录')
  if (data.status !== true) throw loginError(data.msg2 ?? data.msg)
  if (data.weakpwd === true) throw new Error('学习通提示密码过弱，请先在网页端修改密码')
  if (data.containTwoFactorLogin === true) throw new Error('该账号开启了双因子登录，请改用扫码登录')
  if (typeof data.url === 'string' && data.url !== '') {
    try {
      const hop = await request(decodeURIComponent(data.url), { cookies: jar, timeoutMs: 15_000 })
      absorb(jar, hop.setCookies)
    } catch {
      /* the redirect target is optional for the work list */
    }
  }
  if (jar._uid === undefined && jar.uf === undefined && jar.UID === undefined) {
    throw new Error('学习通登录成功但没拿到会话 cookie')
  }
  const ok = await verify({ cookies: jar })
  if (!ok.ok) throw new Error(`登录成功但课程列表校验失败：${ok.reason ?? ''}`.trim())
  return { cookies: jar, account: username }
}

/** Sending the code needs the click captcha; report that instead of pretending. */
export async function sendSmsCode() {
  throw new Error('学习通的「获取验证码」需要人机校验，请在 App 里获取验证码后填进来')
}

/** 手机号 + 短信验证码（验证码由用户在 App 获取）。 */
export async function loginSms({ phone, code }) {
  const jar = {}
  const page = await request(`${PASSPORT}/login?loginType=2&newversion=true&fid=-1&refer=http%3A%2F%2Fi.chaoxing.com`, {
    cookies: jar,
  })
  absorb(jar, page.setCookies)
  const response = await request(`${PASSPORT}/fanyaloginbycode`, {
    method: 'POST',
    headers: {
      'content-type': 'application/x-www-form-urlencoded; charset=UTF-8',
      'x-requested-with': 'XMLHttpRequest',
      origin: PASSPORT,
      referer: `${PASSPORT}/login?loginType=2&newversion=true&fid=-1`,
    },
    body: formBody({
      fid: '-1',
      uname: phone,
      verCode: encodeURIComponent(seal(code)),
      refer: 'http%3A%2F%2Fi.chaoxing.com',
      doubleFactorLogin: '0',
      independentNameId: '0',
      countrycode: '86',
    }),
    cookies: jar,
  })
  absorb(jar, response.setCookies)
  const data = tryJson(response.text)
  if (data === null) throw new Error('学习通返回了非 JSON（可能触发安全校验），请改用扫码登录')
  if (data.status !== true) {
    if (Number(data.type) === 1) throw new Error('该手机号还没有注册学习通，请先在 App 注册')
    throw loginError(data.msg2 ?? data.msg, '请填写 6 位短信验证码')
  }
  if (typeof data.url === 'string' && data.url !== '') {
    try {
      const hop = await request(decodeURIComponent(data.url), { cookies: jar, timeoutMs: 15_000 })
      absorb(jar, hop.setCookies)
    } catch {
      /* optional */
    }
  }
  if (jar._uid === undefined && jar.uf === undefined && jar.UID === undefined) {
    throw new Error('学习通登录成功但没拿到会话 cookie')
  }
  const ok = await verify({ cookies: jar })
  if (!ok.ok) throw new Error(`登录成功但课程列表校验失败：${ok.reason ?? ''}`.trim())
  return { cookies: jar, account: phone }
}

const WORK_ITEM = /<li onclick="goTask\(this\);" data="([^"]+)">([\s\S]*?)<\/li>/g

export async function startLogin() {
  const jar = {}
  const page = await request(
    `${PASSPORT}/cloudscanlogin?mobiletip=${encodeURIComponent('电脑端登录确认')}&time=${Date.now()}&pcrefer=${encodeURIComponent(LOGIN_PAGE)}`,
    { cookies: jar },
  )
  absorb(jar, page.setCookies)
  const uuid = hiddenValue(page.text, 'uuid')
  const enc = hiddenValue(page.text, 'enc')
  if (!uuid || !enc) throw new Error('学习通扫码页没有返回 uuid/enc')
  const image = await request(`${PASSPORT}/createqr?uuid=${uuid}&xxtrefer=&type=1&clientid=&fid=`, {
    cookies: jar,
    binary: true,
  })
  if (image.status !== 200 || image.buffer === null || image.buffer.length < 100) {
    throw new Error(`学习通取二维码失败 (HTTP ${image.status})`)
  }
  return {
    jar,
    uuid,
    enc,
    image: `data:image/png;base64,${image.buffer.toString('base64')}`,
  }
}

function hiddenValue(html, id) {
  const tag = new RegExp(`<input[^>]*id\\s*=\\s*"${id}"[^>]*>`, 'i').exec(html)?.[0]
  if (!tag) return undefined
  return new RegExp(`value\\s*=\\s*"([^"]*)"`, 'i').exec(tag)?.[1]
}

export async function pollLogin(state) {  const response = await request(`${PASSPORT}/getauthstatus`, {
    method: 'POST',
    headers: {
      'content-type': 'application/x-www-form-urlencoded',
      'x-requested-with': 'XMLHttpRequest',
      referer: `${PASSPORT}/cloudscanlogin`,
    },
    body: formBody({ enc: state.enc, uuid: state.uuid }),
    cookies: state.jar,
  })
  absorb(state.jar, response.setCookies)
  const data = tryJson(response.text)
  if (data === null) return { state: 'waiting' }
  if (data.status === true) {
    const ok = await verify({ cookies: state.jar })
    if (!ok.ok) return { state: 'error', message: ok.reason ?? '登录成功但会话校验失败' }
    return { state: 'ok', cookies: { ...state.jar } }
  }
  switch (String(data.type ?? '')) {
    case '4':
      return { state: 'scanned' }
    case '6':
      return { state: 'canceled', message: '手机上取消了登录' }
    case '2':
      return { state: 'expired', message: '二维码已失效，请刷新' }
    case '1':
      return { state: 'error', message: data.mes ?? '参数校验失败' }
    default:
      return { state: 'waiting' }
  }
}

export async function verify(session) {
  const response = await request(`${API}/mycourse/backclazzdata?view=json&rss=1`, {
    cookies: session.cookies,
    timeoutMs: 15_000,
  })
  const data = tryJson(response.text)
  if (data === null) return { ok: false, reason: '课程列表不是 JSON（可能需要重新登录）' }
  if (Number(data.result) !== 1) return { ok: false, reason: String(data.msg ?? '登录态无效') }
  return { ok: true }
}

export async function fetchAll({ cookies, now = new Date() }) {
  const courses = await fetchCourses(cookies)
  const names = new Map(courses.map((course) => [course.courseId, course.name]))
  const page = await request(`${API}/work/stu-work?ut=s`, { cookies, timeoutMs: 20_000 })
  if (page.text.includes('fanyalogin') || page.text.includes('请重新登录')) {
    throw new Error('学习通登录已失效，请重新扫码')
  }
  const items = parseWorkList(page.text)
  const assignments = []
  let index = 0
  const queue = [...items]
  const workers = Array.from({ length: Math.min(4, queue.length) }, async () => {
    for (;;) {
      const current = queue[index]
      index += 1
      if (current === undefined) return
      const courseName = names.get(current.courseId) ?? current.courseName ?? ''
      let deadline = null
      let source = 'unknown'
      let raw = current.remainingRaw ?? ''
      if (current.status !== 'submitted' && current.detailUrl !== '') {
        try {
          const detail = await fetchDeadline(cookies, current.detailUrl, now)
          deadline = detail.deadline
          source = detail.source
          raw = detail.raw ?? raw
        } catch (error) {
          if (String(error.message).includes('登录已失效')) throw error
        }
      }
      if (deadline === null && current.remainingMs !== null) {
        deadline = new Date(now.getTime() + current.remainingMs).toISOString()
        source = 'derived_remaining'
      }
      assignments.push({
        id: `chaoxing:${current.courseId}:${current.title}`,
        platform: id,
        courseName,
        title: current.title,
        deadline,
        deadlineSource: source,
        deadlineRaw: raw,
        status: current.status,
        detailUrl: current.detailUrl,
      })
    }
  })
  await Promise.all(workers)
  return { assignments }
}

async function fetchCourses(cookies) {
  const response = await request(`${API}/mycourse/backclazzdata?view=json&rss=1`, { cookies })
  const data = tryJson(response.text)
  if (data === null || Number(data.result) !== 1) throw new Error('学习通登录已失效，请重新扫码')
  const out = []
  for (const channel of data.channelList ?? []) {
    const content = channel?.content ?? {}
    for (const course of content?.course?.data ?? []) {
      out.push({ courseId: String(course.id), name: String(course.name ?? '') })
    }
  }
  return out
}

function decodeHtml(text) {
  return String(text)
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
}

function parseWorkList(html) {
  const out = []
  WORK_ITEM.lastIndex = 0
  let match
  while ((match = WORK_ITEM.exec(html)) !== null) {
    const detailUrl = decodeHtml(match[1].trim())
    const inner = match[2]
    const aria = /aria-label="([^"]*作业名称[^"]*)"/.exec(inner)?.[1]
    if (!aria) continue
    const parsed = parseAria(aria)
    if (!parsed) continue
    const courseId = (() => {
      try {
        return new URL(detailUrl).searchParams.get('courseId') ?? ''
      } catch {
        return ''
      }
    })()
    out.push({
      ...parsed,
      detailUrl,
      courseId,
      title: parsed.title.replace(/\s+/g, ' ').trim(),
    })
  }
  return out
}

function parseAria(aria) {
  const remainingIndex = aria.lastIndexOf('剩余时间')
  const remainingRaw = remainingIndex >= 0 ? aria.slice(remainingIndex + 4).trim() : ''
  const head = remainingIndex >= 0 ? aria.slice(0, remainingIndex) : aria
  const courseIndex = head.lastIndexOf('所属课程')
  const courseName = courseIndex >= 0 ? head.slice(courseIndex + 4).trim() : ''
  const beforeCourse = courseIndex >= 0 ? head.slice(0, courseIndex) : head
  const statusIndex = beforeCourse.lastIndexOf('作业状态')
  if (statusIndex < 0) return null
  const statusText = beforeCourse.slice(statusIndex + 4).trim()
  const titleIndex = beforeCourse.lastIndexOf('作业名称')
  if (titleIndex < 0) return null
  const title = beforeCourse.slice(titleIndex + 4, statusIndex).trim()
  return {
    title,
    courseName,
    status: mapStatus(statusText),
    remainingRaw,
    remainingMs: parseRemaining(remainingRaw),
  }
}

function mapStatus(text) {
  if (text === '未提交') return 'unsubmitted'
  if (text === '已完成' || text === '待批阅') return 'submitted'
  return 'unknown'
}

function parseRemaining(raw) {
  const pattern = /(\d+)\s*(天|小时|分钟)/g
  let total = 0
  let found = false
  let match
  while ((match = pattern.exec(raw)) !== null) {
    found = true
    const value = Number(match[1])
    if (match[2] === '天') total += value * 86_400_000
    else if (match[2] === '小时') total += value * 3_600_000
    else total += value * 60_000
  }
  return found ? total : null
}

async function fetchDeadline(cookies, detailUrl, now) {
  const response = await request(detailUrl, { cookies, timeoutMs: 20_000 })
  if (response.url.includes('passport2.chaoxing.com/login')) {
    throw new Error('学习通登录已失效，请重新扫码')
  }
  const html = response.text
  return { ...parseDeadline(html, now), raw: deadlineRaw(html) }
}

function deadlineRaw(html) {
  const text = /<h4[^>]*>([^<]*截止时间[^<]*)<\/h4>/.exec(html)?.[1]
  if (text) return text.replace(/<[^>]+>/g, '').trim()
  return /aria-label="([^"]*截止时间[^"]*)"/.exec(html)?.[1] ?? ''
}

function parseDeadline(html, now) {
  const full = /截止时间[：:]\s*(\d{4})-(\d{1,2})-(\d{1,2})\s+(\d{1,2}):(\d{2})/.exec(html)
  if (full) {
    const date = beijingTime(
      Number(full[1]),
      Number(full[2]),
      Number(full[3]),
      Number(full[4]),
      Number(full[5]),
    )
    return { deadline: date.toISOString(), source: 'detail_exact' }
  }
  const monthDay = /截止时间[：:]\s*(\d{1,2})-(\d{1,2})\s+(\d{1,2}):(\d{2})/.exec(html)
  if (monthDay) {
    const date = withYear(
      now,
      Number(monthDay[1]),
      Number(monthDay[2]),
      Number(monthDay[3]),
      Number(monthDay[4]),
    )
    return { deadline: date.toISOString(), source: 'detail_exact' }
  }
  const aria = /aria-label="截止时间(\d{1,2})月(\d{1,2})日(\d{1,2})时(\d{1,2})分(?:(\d{1,2})秒)?"/.exec(html)
  if (aria) {
    const date = withYear(
      now,
      Number(aria[1]),
      Number(aria[2]),
      Number(aria[3]),
      Number(aria[4]),
      Number(aria[5] ?? 0),
    )
    return { deadline: date.toISOString(), source: 'detail_exact' }
  }
  return { deadline: null, source: 'unknown' }
}

function withYear(now, month, day, hour, minute, second = 0) {
  let date = beijingTime(now.getFullYear(), month, day, hour, minute, second)
  if (date.getTime() < now.getTime() - 2 * 86_400_000) {
    date = beijingTime(now.getFullYear() + 1, month, day, hour, minute, second)
  }
  return date
}
