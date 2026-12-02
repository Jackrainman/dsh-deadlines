/** Yuketang / 雨课堂 adapter. */

import { absorb, request, tryJson } from '../http.js'
import { qrDataUrl } from '../qr.js'

export const id = 'yuketang'
export const name = '雨课堂'
/**
 * Password and SMS sign-in both pass through Tencent's captcha, which only a
 * browser can solve, so the page offers the QR code alone.
 */
export const loginMethods = ['qr']
export const loginNote = '雨课堂的账密/短信登录需要腾讯防水墙校验，目前只支持扫码。'
export const defaultBaseUrl = 'https://www.yuketang.cn'

export async function startLogin(ctx = {}) {
  const base = ctx.baseUrl ?? defaultBaseUrl
  const response = await request(`${base}/api/v3/user/login/app-web-pre-info`, { timeoutMs: 15_000 })
  const data = tryJson(response.text)
  const payload = data?.data
  if (!payload?.qrContent || !payload?.token) throw new Error('雨课堂没有返回二维码内容')
  return {
    token: payload.token,
    qrContent: payload.qrContent,
    image: qrDataUrl(payload.qrContent, { margin: 3 }),
  }
}

export async function pollLogin(state, ctx = {}) {
  const base = ctx.baseUrl ?? defaultBaseUrl
  let response
  try {
    response = await request(`${base}/api/v3/user/login/app-web-login`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ token: state.token }),
      timeoutMs: 8_000,
    })
  } catch {
    return { state: 'waiting' }
  }
  if (response.status === 504 || response.status === 0) return { state: 'waiting' }
  if (response.status === 400) return { state: 'expired', message: '二维码已失效，请刷新' }
  if (response.status !== 200) return { state: 'waiting' }
  const data = tryJson(response.text)
  if (data?.code === 50400) return { state: 'expired', message: '二维码已失效，请刷新' }
  if (data?.code !== 0 || !data?.data) return { state: 'waiting' }
  const { UserID, Auth } = data.data
  if (!UserID || !Auth) return { state: 'waiting' }

  const jar = {}
  const login = await request(`${base}/pc/web_login`, {
    method: 'POST',
    headers: {
      'content-type': 'application/x-www-form-urlencoded; charset=UTF-8',
      origin: base,
      referer: `${base}/web`,
    },
    body: JSON.stringify({ UserID, Auth }),
    timeoutMs: 20_000,
  })
  absorb(jar, login.setCookies)
  if (Object.keys(jar).length === 0) return { state: 'error', message: '雨课堂登录成功但没有下发 Cookie' }
  const check = await verify({ cookies: jar, baseUrl: base })
  if (!check.ok) return { state: 'error', message: check.reason ?? '会话校验失败' }
  return { state: 'ok', cookies: jar }
}

export async function verify(session) {
  const base = session.baseUrl ?? defaultBaseUrl
  const response = await request(`${base}/v/course_meta/learning_list/`, {
    cookies: session.cookies,
    headers: { accept: 'application/json' },
    timeoutMs: 15_000,
  })
  const data = tryJson(response.text)
  if (data === null || !Array.isArray(data.data)) return { ok: false, reason: '课程列表无法解析' }
  return { ok: true }
}

export async function fetchAll({ cookies, baseUrl = defaultBaseUrl, now = new Date() }) {
  const courses = await fetchCourses(cookies, baseUrl)
  const cutoff = now.getTime() - 30 * 86_400_000
  const results = await mapLimit(courses, 4, async (course) => {
    const cid = String(course.classroom_id)
    try {
      const data = await fetchChapter(cookies, baseUrl, cid)
      const chapters = data?.data?.course_chapter
      // 只有真的有作业的课程才去取签名和提交状态，避免 18 门课白跑两轮请求。
      if (!hasHomework(chapters)) return { course, chapters, schedules: null }
      try {
        const sign = await fetchCourseSign(cookies, baseUrl, cid)
        const schedules = await fetchSchedules(cookies, baseUrl, cid, sign)
        return { course, chapters, schedules }
      } catch (error) {
        return { course, chapters, statusError: error }
      }
    } catch (error) {
      return { course, error }
    }
  })

  const assignments = []
  const seen = new Set()
  let readable = 0
  let failed = 0
  let statusFailed = 0
  let skippedOld = 0

  for (const result of results) {
    if (result.error) {
      failed += 1
      if (/登录已失效/.test(result.error.message)) throw result.error
      continue
    }
    if (!Array.isArray(result.chapters)) continue
    readable += 1
    if (result.statusError) statusFailed += 1
    const schedules = result.schedules ?? {}
    for (const chapter of result.chapters) {
      for (const leaf of chapter?.section_leaf_list ?? []) {
        const type = Number(leaf?.leaf_type)
        // 5 = 作业/试卷（现网），6 = 作业（部分学校版本）
        if (type !== 5 && type !== 6) continue
        if (leaf.is_show === false || leaf.is_locked === true) continue
        const deadlineMs = positiveMs(leaf.score_deadline) ?? positiveMs(leaf.end_time)
        if (deadlineMs !== null && deadlineMs < cutoff) {
          skippedOld += 1
          continue
        }
        if (deadlineMs === null && !recent(leaf.start_time, cutoff)) continue
        const key = `${result.course.classroom_id}:${leaf.id}`
        if (seen.has(key)) continue
        seen.add(key)
        const progress = schedules[leaf.id] ?? null
        assignments.push({
          id: `yuketang:${key}`,
          platform: id,
          courseName: String(result.course.course_name ?? result.course.classroom_name ?? ''),
          title: String(leaf.name ?? '').replace(/\s+/g, ' ').trim(),
          deadline: deadlineMs === null ? null : new Date(deadlineMs).toISOString(),
          deadlineSource: deadlineMs === null ? 'unknown' : 'platform_exact',
          deadlineRaw: deadlineMs === null ? '' : String(deadlineMs),
          status: statusOf(type, progress),
          progress: progressOf(progress),
          kind: 'homework',
          detailUrl: `${baseUrl}/v2/web/studentLog/${result.course.classroom_id}`,
        })
      }
    }
  }

  const warnings = []
  if (assignments.length === 0) {
    warnings.push(
      readable === 0
        ? '雨课堂没有可读取的课程章节'
        : skippedOld > 0
          ? '雨课堂只有已截止超过 30 天的作业'
          : '雨课堂没有找到进行中的作业',
    )
  }
  if (failed > 0) warnings.push(`${failed} 门课程读取失败`)
  if (statusFailed > 0) warnings.push(`${statusFailed} 门课程的提交状态读取失败`)
  return { assignments, warning: warnings.join('；') }
}

async function fetchCourses(cookies, baseUrl) {
  const response = await request(`${baseUrl}/v/course_meta/learning_list/`, {
    cookies,
    headers: { accept: 'application/json' },
    timeoutMs: 20_000,
  })
  const data = tryJson(response.text)
  if (data === null) throw new Error('雨课堂登录已失效，请重新扫码')
  if (data.op === 'web_redirect') throw new Error('雨课堂登录已失效，请重新扫码')
  if (!Array.isArray(data.data)) throw new Error('雨课堂课程列表结构异常')
  return data.data
}

async function fetchChapter(cookies, baseUrl, classroomId) {
  const response = await request(
    `${baseUrl}/mooc-api/v1/lms/learn/course/chapter?cid=${encodeURIComponent(classroomId)}`,
    {
      cookies,
      headers: { accept: 'application/json', xtbz: 'ykt' },
      timeoutMs: 20_000,
    },
  )
  if (response.status === 401 || response.status === 403) throw new Error('雨课堂登录已失效，请重新扫码')
  const data = tryJson(response.text)
  if (data === null) throw new Error('雨课堂课程章节结构异常')
  if (data.op === 'web_redirect') throw new Error('雨课堂登录已失效，请重新扫码')
  if (data.success === false) throw new Error(`雨课堂课程章节无法读取（${data.msg ?? data.error_code ?? '未知'}）`)
  return data
}

function hasHomework(chapters) {
  if (!Array.isArray(chapters)) return false
  return chapters.some((chapter) =>
    (chapter?.section_leaf_list ?? []).some((leaf) => {
      const type = Number(leaf?.leaf_type)
      return (type === 5 || type === 6) && leaf?.is_show !== false && leaf?.is_locked !== true
    }),
  )
}

/**
 * 提交状态必须带课程签名；签名只从单课信息接口里取，否则 schedule 返回
 * 20002「参数错误」。一次取到后整门课复用。
 */
async function fetchCourseSign(cookies, baseUrl, classroomId) {
  const response = await request(
    `${baseUrl}/v2/api/web/classrooms/${encodeURIComponent(classroomId)}?role=5`,
    {
      cookies,
      headers: { accept: 'application/json', xtbz: 'ykt' },
      timeoutMs: 15_000,
    },
  )
  if (response.status === 401 || response.status === 403) throw new Error('雨课堂登录已失效，请重新扫码')
  const data = tryJson(response.text)
  const sign = data?.data?.course_sign
  if (typeof sign !== 'string' || sign === '') throw new Error('雨课堂课程签名读取失败')
  return sign
}

/** 每片叶子一条学习进度，作业的 status 才是「交没交」的权威字段。 */
async function fetchSchedules(cookies, baseUrl, classroomId, sign) {
  const query = new URLSearchParams({
    cid: classroomId,
    classroom_id: classroomId,
    sign,
    is_h5: 'true',
  })
  const response = await request(
    `${baseUrl}/mooc-api/v1/lms/learn/course/schedule?${query.toString()}`,
    {
      cookies,
      headers: { accept: 'application/json', xtbz: 'ykt' },
      timeoutMs: 20_000,
    },
  )
  if (response.status === 401 || response.status === 403) throw new Error('雨课堂登录已失效，请重新扫码')
  const data = tryJson(response.text)
  if (data === null) throw new Error('雨课堂学习进度结构异常')
  if (data.success === false) {
    throw new Error(`雨课堂学习进度无法读取（${data.msg ?? data.error_code ?? '未知'}）`)
  }
  return data.data?.leaf_schedules ?? {}
}

/**
 * 5/9 类作业：1 未开始、2 进行中、3 待批改、4 部分批改、5 已批改。
 * 3/4/5 都已提交；2 只是作答进度，done == total 也可能没点提交。
 */
function statusOf(leafType, entry) {
  if (entry === null || typeof entry !== 'object') return 'unknown'
  const code = Number(entry.status)
  if (code === 3 || code === 4 || code === 5) return 'submitted'
  if (code === 1 || code === 2) return 'unsubmitted'
  if (leafType === 6) {
    const total = Number(entry.total)
    const done = Number(entry.done)
    if (Number.isFinite(total) && total > 0 && Number.isFinite(done)) {
      return done > 0 && done >= total ? 'submitted' : 'unsubmitted'
    }
  }
  return 'unknown'
}

function progressOf(entry) {
  if (entry === null || typeof entry !== 'object') return null
  const done = Number(entry.done)
  const total = Number(entry.total)
  if (!Number.isFinite(done) || !Number.isFinite(total)) return null
  return { done, total }
}

function positiveMs(raw) {
  const value = Number(raw)
  return Number.isFinite(value) && value > 1_000_000_000_000 ? value : null
}

function recent(raw, cutoff) {
  const value = positiveMs(raw)
  return value !== null && value >= cutoff
}

/** 小并发地图，课程多时把 18 次章节请求压到几秒内。 */
async function mapLimit(items, limit, fn) {
  const results = new Array(items.length)
  let next = 0
  const workers = Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (next < items.length) {
      const index = next
      next += 1
      results[index] = await fn(items[index], index)
    }
  })
  await Promise.all(workers)
  return results
}
