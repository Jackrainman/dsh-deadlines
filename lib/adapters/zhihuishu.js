/** Zhihuishu / 智慧树 (AI courses) adapter. */

import { absorb, beijingTime, request, tryJson } from '../http.js'
import { legacyLoginEnvelope, sealZhihuishu, sealZhihuishuLogin } from '../crypto.js'

export const id = 'zhihuishu'
export const name = '智慧树'
export const loginMethods = ['qr', 'password', 'sms']
/** Sending the SMS needs NetEase's slider, which no headless client can pass. */
export const smsSend = false
export const loginNote = '智慧树的「获取验证码」需要人机校验，请先在官网或 App 获取验证码再填进来。'

const PASSPORT = 'https://passport.zhihuishu.com'
const USER = 'https://user.zhihuishu.com'
const GOLOGIN = 'https://onlineservice-api.zhihuishu.com/login/gologin'
const SERVICE = GOLOGIN
const AI_HOME = 'https://ai.zhihuishu.com/'
const AI_RUN = 'https://kg-ai-run.zhihuishu.com/run/gateway/t'
const RUN_STUDENT = 'https://kg-run-student.zhihuishu.com/student/gateway/t'

const LOGIN_STATUS = {
  '-1': '智慧树账号或密码错误',
  '-2': '智慧树返回了无法解析的请求',
  '-4': '密码错误次数较多，请改用扫码登录',
  '-5': '密码过于简单，请先在官网修改密码',
  '-6': '连续登录失败，账号已锁定 5 分钟',
  '-11': '智慧树服务异常，请稍后再试',
  '-12': '需要先通过智慧树的安全验证，请改用扫码登录',
  '-13': '智慧树判定为异地登录，请改用扫码登录',
}

function loginError(status, extra) {
  return new Error(LOGIN_STATUS[String(status)] ?? extra ?? `智慧树登录失败（status ${status}）`)
}

/**
 * Follow the CAS redirect chain by hand: `fetch` collapses cross-domain hops to
 * the last response, which would drop the cookies the AI course APIs need.
 */
async function completeLogin(jar, oncePassword) {
  let url = `${PASSPORT}/login?pwd=${encodeURIComponent(oncePassword)}&service=${encodeURIComponent(SERVICE)}`
  for (let hop = 0; hop < 6; hop += 1) {
    const response = await request(url, { cookies: jar, redirect: 'manual', timeoutMs: 20_000 })
    absorb(jar, response.setCookies)
    const location = response.headers.get('location')
    if (location === null || response.status < 300 || response.status >= 400) break
    url = location.startsWith('//') ? `https:${location}` : new URL(location, url).href
  }
  // Each domain keeps its own SERVERID under the same name; visit the AI host so
  // the jar ends up with the value that kg-ai-run expects.
  try {
    const home = await request(AI_HOME, { cookies: jar, timeoutMs: 15_000 })
    absorb(jar, home.setCookies)
  } catch {
    /* the AI host is optional for the session check below */
  }
  const check = await verify({ cookies: jar })
  if (!check.ok) throw new Error(check.reason ?? '登录成功但课程列表校验失败')
  return { cookies: jar }
}

/** 手机号 + 密码（旧 AJAX 接口，前几次不需要图形验证码）。 */
export async function loginPassword({ username, password }) {
  const jar = {}
  const page = await request(`${PASSPORT}/login?service=${encodeURIComponent(SERVICE)}`, { cookies: jar })
  absorb(jar, page.setCookies)
  const response = await request(`${PASSPORT}/user/validateAccountAndPassword`, {
    method: 'POST',
    headers: {
      'content-type': 'application/x-www-form-urlencoded; charset=UTF-8',
      'x-requested-with': 'XMLHttpRequest',
      origin: PASSPORT,
      referer: `${PASSPORT}/login`,
    },
    body: new URLSearchParams({
      secretStr: legacyLoginEnvelope({ account: username, password }),
    }).toString(),
    cookies: jar,
  })
  absorb(jar, response.setCookies)
  const data = tryJson(response.text)
  if (data === null) throw new Error('智慧树返回了非 JSON（可能触发安全校验），请改用扫码登录')
  if (Number(data.status) !== 1) throw loginError(data.status)
  if (typeof data.pwd !== 'string' || data.pwd === '') {
    throw new Error('智慧树没有返回一次性密码，请改用扫码登录')
  }
  const done = await completeLogin(jar, data.pwd)
  return { cookies: done.cookies, account: username }
}

/** Sending the code needs the slider; report that instead of pretending. */
export async function sendSmsCode() {
  throw new Error('智慧树的「获取验证码」需要人机校验，请在官网或 App 获取验证码后填进来')
}

/** 手机号 + 短信验证码（验证码由用户在官网/App 获取）。 */
export async function loginSms({ phone, code }) {
  const response = await request(`${USER}/zhsuser/login/bySmsCode`, {
    method: 'POST',
    headers: {
      'content-type': 'application/json;charset=UTF-8',
      origin: 'https://login.zhihuishu.com',
      referer: 'https://login.zhihuishu.com/',
    },
    body: sealZhihuishuLogin({ mobile: phone, areaCode: '86', smsCode: code }),
    timeoutMs: 20_000,
  })
  const data = tryJson(response.text)
  if (data === null) throw new Error('智慧树返回了非 JSON（可能触发安全校验），请改用扫码登录')
  if (Number(data.status) !== 1) {
    if (Number(data.status) === 3 || Number(data.status) === 4) {
      throw new Error('该账号需要先设置密码，请先在官网登录一次')
    }
    if (Number(data.status) === -1) throw new Error('验证码错误或已过期，请重新获取')
    throw loginError(data.status)
  }
  const once = data.rt?.pwd
  if (typeof once !== 'string' || once === '') throw new Error('智慧树没有返回一次性密码，请改用扫码登录')
  const jar = {}
  const done = await completeLogin(jar, once)
  return { cookies: done.cookies, account: phone }
}


export async function startLogin() {
  const jar = {}
  const page = await request(`${PASSPORT}/login?service=${encodeURIComponent(GOLOGIN)}`, {
    cookies: jar,
    timeoutMs: 20_000,
  })
  absorb(jar, page.setCookies)
  const response = await request(`${PASSPORT}/qrCodeLogin/getLoginQrImg`, {
    cookies: jar,
    timeoutMs: 15_000,
  })
  const data = tryJson(response.text)
  const img = data?.img
  const qrToken = data?.qrToken
  if (!img || !qrToken) {
    absorb(jar, response.setCookies)
    const retry = await request(`${PASSPORT}/qrCodeLogin/getLoginQrImg`, { cookies: jar })
    const again = tryJson(retry.text)
    if (!again?.img || !again?.qrToken) throw new Error('智慧树没有返回二维码')
    absorb(jar, retry.setCookies)
    return { jar, qrToken: again.qrToken, image: `data:image/png;base64,${again.img}` }
  }
  return { jar, qrToken, image: `data:image/png;base64,${img}` }
}

export async function pollLogin(state) {
  const response = await request(
    `${PASSPORT}/qrCodeLogin/getLoginQrInfo?qrToken=${encodeURIComponent(state.qrToken)}`,
    { cookies: state.jar, timeoutMs: 15_000 },
  )
  absorb(state.jar, response.setCookies)
  const data = tryJson(response.text)
  if (data === null) return { state: 'waiting' }
  const status = Number(data.status)
  if (status === 1) {
    const once = data.oncePassword
    if (!once) return { state: 'error', message: '智慧树没有返回一次性密码' }
    // The browser page reports the scan to passport before redeeming the password;
    // failing to do so does not block the login, so a failure here is ignored.
    try {
      await request(`${PASSPORT}/user/abnormalLogin`, {
        method: 'POST',
        headers: {
          'content-type': 'application/x-www-form-urlencoded; charset=UTF-8',
          'x-requested-with': 'XMLHttpRequest',
          origin: PASSPORT,
          referer: `${PASSPORT}/login`,
        },
        body: new URLSearchParams({ uuid: String(data.uuid ?? state.qrToken) }).toString(),
        cookies: state.jar,
        timeoutMs: 15_000,
      })
    } catch {
      /* best effort */
    }
    try {
      const done = await completeLogin(state.jar, once)
      return { state: 'ok', cookies: done.cookies }
    } catch (error) {
      return { state: 'error', message: error instanceof Error ? error.message : String(error) }
    }
  }
  if (status === 0) return { state: 'scanned' }
  if (status === 2) return { state: 'expired', message: '二维码已失效，请刷新' }
  if (status === 3) return { state: 'canceled', message: '已在手机上取消' }
  return { state: 'waiting' }
}

export async function verify(session) {
  const courses = await fetchCourses(session.cookies)
  if (courses === null) return { ok: false, reason: '课程列表无法解析，请重新扫码' }
  return { ok: true }
}

async function fetchCourses(cookies) {
  const payload = { curTime: new Date().toISOString() }
  const secret = sealZhihuishu(payload, 'ai')
  const url = `${AI_RUN}/flipped/home-all-course-list?secretStr=${encodeURIComponent(secret)}&date=${Date.now()}`
  const response = await request(url, {
    cookies,
    headers: { accept: 'application/json' },
    timeoutMs: 20_000,
  })
  const data = tryJson(response.text)
  if (data === null || Number(data.code) !== 200) return null
  return Array.isArray(data.data) ? data.data : []
}

export async function fetchAll({ cookies, now = new Date() }) {
  const courses = await fetchCourses(cookies)
  if (courses === null) throw new Error('智慧树登录已失效，请重新扫码')
  const assignments = []
  let warnings = []
  const cutoff = now.getTime() - 45 * 86_400_000

  for (const course of courses) {
    const courseId = String(course.courseId ?? '')
    const classId = course.classId
    if (courseId === '' || classId === undefined) continue
    const payload = {
      courseId,
      classId,
      taskType: 1,
      status: 0,
      curTime: new Date().toISOString(),
    }
    const body = JSON.stringify({
      secretStr: sealZhihuishu(payload, 'ai'),
      dateFormate: String(Date.now()),
    })
    let data
    try {
      const response = await request(`${RUN_STUDENT}/task/taskList`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', accept: 'application/json' },
        body,
        cookies,
        timeoutMs: 20_000,
      })
      data = tryJson(response.text)
    } catch {
      continue
    }
    if (data === null || Number(data.code) !== 200 || !Array.isArray(data.data)) continue

    for (const task of data.data) {
      const deadline = parseTime(task.endTime) ?? parseTime(task.latestSubmitTime) ?? parseTime(task.limitSubmitTime)
      if (deadline === null) {
        // A task without any deadline is only interesting while unfinished.
        if (Number(task.status) === 2) continue
      } else if (Date.parse(deadline) < cutoff && Number(task.status) === 2) {
        continue
      }
      assignments.push({
        id: `zhihuishu:${courseId}:${task.id}`,
        platform: id,
        courseName: String(course.courseName ?? ''),
        title: String(task.taskName ?? '').replace(/\s+/g, ' ').trim(),
        deadline,
        deadlineSource: deadline === null ? 'unknown' : 'platform_exact',
        deadlineRaw: task.endTime ?? '',
        status: mapStatus(task),
        detailUrl: `https://kglearninghub.zhihuishu.com/homePro/${courseId}`,
      })
    }
    if (warnings.length > 5) warnings = warnings.slice(0, 5)
  }
  return { assignments, warning: warnings.join('；') }
}

function mapStatus(task) {
  const status = Number(task.status)
  if (status === 2) return 'submitted'
  if (status === 0 || status === 1) return 'unsubmitted'
  if (Number(task.examStatus) === 7) return 'submitted'
  return 'unknown'
}

function parseTime(value) {
  if (value === undefined || value === null || value === '') return null
  if (typeof value === 'number' || /^\d{13}$/.test(String(value))) {
    const date = new Date(Number(value))
    return Number.isNaN(date.getTime()) ? null : date.toISOString()
  }
  const text = String(value).trim()
  const match = /^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2})(?::(\d{2}))?$/.exec(text)
  if (match) {
    const date = beijingTime(
      Number(match[1]),
      Number(match[2]),
      Number(match[3]),
      Number(match[4]),
      Number(match[5]),
      Number(match[6] ?? 0),
    )
    return Number.isNaN(date.getTime()) ? null : date.toISOString()
  }
  const parsed = Date.parse(text)
  return Number.isNaN(parsed) ? null : new Date(parsed).toISOString()
}
