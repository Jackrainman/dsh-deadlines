/**
 * dsh-deadlines — 滴答清单（Dida365 / TickTick）单向同步。
 *
 * 只做「作业 → 滴答」：把未交、未截止的作业写成滴答任务，用于手机/桌面提醒。
 * 认证用网页版「设置 → 账户与安全 → API 口令」生成的口令（Bearer），
 * 不需要开发者应用、OAuth 回调或账号密码。口令只存本机，接口不回显。
 */

import { chmod, mkdir, readFile, rename, writeFile } from 'node:fs/promises'
import { homedir } from 'node:os'
import path from 'node:path'

const DATA_DIR = path.join(homedir(), '.dsh', 'storages', 'dsh-deadlines')
const CONFIG_FILE = path.join(DATA_DIR, 'ticktick.json')

const PROJECT_NAME = '作业截止'
const TIME_ZONE = 'Asia/Shanghai'
const MAX_PUSH = 200

export const REGIONS = {
  cn: {
    id: 'cn',
    label: '国内版',
    base: 'https://api.dida365.com/open/v1',
    site: 'https://dida365.com',
  },
  intl: {
    id: 'intl',
    label: '国际版',
    base: 'https://api.ticktick.com/open/v1',
    site: 'https://ticktick.com',
  },
}

const PLATFORM_LABELS = {
  chaoxing: '学习通',
  yuketang: '雨课堂',
  zhihuishu: '智慧树',
  educoder: '头歌',
  manual: '手动添加',
}

/* ------------------------------------------------------------- storage */

function defaultConfig(region = 'cn') {
  return {
    token: '',
    region: REGIONS[region] ? region : 'cn',
    projectId: null,
    projectName: null,
    mapping: {},
    lastSyncAt: null,
    lastResult: null,
    savedAt: null,
  }
}

async function readConfig(file) {
  try {
    const data = JSON.parse(await readFile(file, 'utf8'))
    if (data === null || typeof data !== 'object') return defaultConfig()
    const region = REGIONS[data.region] ? data.region : 'cn'
    return {
      ...defaultConfig(region),
      ...data,
      region,
      mapping: data.mapping !== null && typeof data.mapping === 'object' ? data.mapping : {},
    }
  } catch {
    return defaultConfig()
  }
}

async function writeConfig(file, config) {
  await mkdir(path.dirname(file), { recursive: true })
  const temp = `${file}.tmp`
  await writeFile(temp, JSON.stringify(config, null, 2), { encoding: 'utf8', mode: 0o600 })
  try {
    await chmod(temp, 0o600)
  } catch {
    // Windows 忽略 POSIX mode；目录本身已限制为当前用户。
  }
  await rename(temp, file)
}

/* --------------------------------------------------------------- errors */

function httpError(status, payload) {
  const detail =
    payload?.error_description || payload?.error || payload?.message || payload?.errors?.[0]?.message || ''
  if (status === 401) return new Error('口令无效或已失效，请重新生成 API 口令')
  if (status === 403) return new Error('没有权限：口令可能已被重置')
  if (status === 404) return new Error('清单或任务不存在（可能已被删除）')
  if (status === 429) return new Error('请求太频繁，请稍后再试')
  return new Error(`滴答清单返回 ${status}${detail ? `：${detail}` : ''}`)
}

async function call(config, fetchImpl, method, pathname, body) {
  const base = REGIONS[config.region]?.base ?? REGIONS.cn.base
  let response
  try {
    response = await fetchImpl(`${base}${pathname}`, {
      method,
      headers: {
        Authorization: `Bearer ${config.token}`,
        Accept: 'application/json',
        ...(body === undefined ? {} : { 'Content-Type': 'application/json' }),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: AbortSignal.timeout(15_000),
    })
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error)
    throw new Error(`连不上滴答清单（${reason}）`)
  }
  const text = await response.text()
  let payload = null
  if (text !== '') {
    try {
      payload = JSON.parse(text)
    } catch {
      payload = null
    }
  }
  if (!response.ok) throw httpError(response.status, payload)
  return payload
}

/* ------------------------------------------------------------- mapping */

export function normalizeTitle(value) {
  return String(value ?? '')
    .toLowerCase()
    .replace(/[\s\u3000]+/g, '')
    .replace(/[（）()【】[\]「」《》<>·:：,，.。!！?？'"“”‘’\-—_/\\|]/g, '')
}

export function priorityFor(deadlineMs, nowMs) {
  const left = deadlineMs - nowMs
  if (left <= 24 * 3_600_000) return 5
  if (left <= 72 * 3_600_000) return 3
  return 1
}

export function remindersFor(deadlineMs, nowMs) {
  const left = deadlineMs - nowMs
  if (left > 30 * 3_600_000) return ['TRIGGER:P1DT0H0M0S', 'TRIGGER:PT0S']
  if (left > 2 * 3_600_000) return ['TRIGGER:PT2H', 'TRIGGER:PT0S']
  return ['TRIGGER:PT0S']
}

/** 滴答要求 `yyyy-MM-dd'T'HH:mm:ssZ`，统一按北京时间写。 */
export function formatDue(iso) {
  if (iso === null || iso === undefined || iso === '') return null
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return null
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: TIME_ZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  }).formatToParts(date)
  const pick = (type) => parts.find((part) => part.type === type)?.value ?? '00'
  const hour = pick('hour') === '24' ? '00' : pick('hour')
  return `${pick('year')}-${pick('month')}-${pick('day')}T${hour}:${pick('minute')}:${pick('second')}+0800`
}

function dueText(iso) {
  const formatted = formatDue(iso)
  if (formatted === null) return ''
  return `${formatted.slice(0, 10)} ${formatted.slice(11, 16)}`
}

function truncate(value, max) {
  const text = String(value ?? '').trim()
  return text.length > max ? `${text.slice(0, max - 1)}…` : text
}

export function buildTask(assignment, projectId, nowMs) {
  const deadline = Date.parse(assignment.deadline)
  const platform = PLATFORM_LABELS[assignment.platform] ?? assignment.platform
  const lines = [`平台：${platform}`]
  const course = assignment.courseName ?? assignment.course
  if (course) lines.push(`课程：${course}`)
  if (Number.isFinite(deadline)) lines.push(`截止：${dueText(assignment.deadline)}`)
  if (assignment.status === 'submitted') lines.push('状态：已交')
  else lines.push('状态：未交')
  if (assignment.detailUrl) lines.push(String(assignment.detailUrl))
  lines.push('由 DSH「作业截止」同步')
  return {
    title: truncate(assignment.title || '未命名作业', 180),
    projectId,
    content: lines.join('\n'),
    dueDate: formatDue(assignment.deadline),
    timeZone: TIME_ZONE,
    isAllDay: false,
    priority: priorityFor(deadline, nowMs),
    reminders: remindersFor(deadline, nowMs),
  }
}

function platformMarker(platform) {
  return `平台：${PLATFORM_LABELS[platform] ?? platform}`
}

/**
 * 改期时把任务完整回传，只覆盖标题/内容/截止时间。
 * 滴答的更新接口会按传入字段覆盖，漏传的字段可能被清空；而且优先级/提醒
 * 可能是用户在四象限里手动调过的，同步不应该把它们改回去。
 */
export function buildUpdate(existing, assignment, projectId, nowMs) {
  const base = buildTask(assignment, projectId, nowMs)
  return {
    id: String(existing.id),
    projectId: String(projectId),
    title: base.title,
    content: base.content,
    desc: existing.desc ?? '',
    isAllDay: false,
    ...(existing.startDate ? { startDate: existing.startDate } : {}),
    dueDate: base.dueDate,
    timeZone: TIME_ZONE,
    reminders: Array.isArray(existing.reminders) ? existing.reminders : base.reminders,
    repeatFlag: existing.repeatFlag ?? '',
    priority: Number.isInteger(existing.priority) ? existing.priority : base.priority,
    ...(existing.sortOrder === undefined ? {} : { sortOrder: existing.sortOrder }),
    ...(Array.isArray(existing.tags) ? { tags: existing.tags } : {}),
    items: Array.isArray(existing.items) ? existing.items : [],
    ...(existing.kind ? { kind: existing.kind } : {}),
  }
}

/** 标题相同、且平台标记不冲突，视为同一条任务。 */
function sameTask(task, assignment) {
  if (normalizeTitle(task.title) !== normalizeTitle(assignment.title)) return false
  const content = String(task.content ?? '')
  if (!content.includes('平台：')) return true
  return content.includes(platformMarker(assignment.platform))
}

/**
 * 只做计划，不发请求。返回 create / update / adopt / skip，便于测试与先看条数。
 */
export function planPush({ assignments, tasks, mapping, projectId, nowMs = Date.now(), doneKeys = new Set() }) {
  const byId = new Map()
  for (const task of tasks) {
    if (task?.id) byId.set(String(task.id), task)
  }
  const used = new Set()
  const create = []
  const update = []
  const adopt = []
  const skip = []
  const open = (Array.isArray(assignments) ? assignments : [])
    .filter((item) => item && item.status !== 'submitted')
    .filter((item) => Number.isFinite(Date.parse(item.deadline)))
  const valid = open.filter((item) => Date.parse(item.deadline) > nowMs).slice(0, MAX_PUSH)
  const past = open.length - valid.length

  for (const assignment of valid) {
    const key = `${assignment.platform}:${assignment.id}`
    const mapped = mapping?.[key]
    const existing = mapped?.taskId ? byId.get(String(mapped.taskId)) : null
    if (!existing && mapped?.taskId && doneKeys.has(key)) {
      skip.push({ key, assignment, reason: 'completed' })
      continue
    }
    if (existing) {
      used.add(existing.id)
      const due = formatDue(assignment.deadline)
      if (mapped.due && mapped.due !== due) {
        update.push({ key, assignment, taskId: existing.id, due, task: existing })
      } else {
        skip.push({ key, assignment, reason: 'unchanged' })
      }
      continue
    }
    const twin = tasks.find((task) => task?.id && !used.has(String(task.id)) && sameTask(task, assignment))
    if (twin) {
      used.add(String(twin.id))
      adopt.push({ key, assignment, taskId: String(twin.id), due: formatDue(assignment.deadline) })
      skip.push({ key, assignment, reason: 'exists' })
      continue
    }
    create.push({ key, assignment, task: buildTask(assignment, projectId, nowMs) })
  }

  return { create, update, adopt, skip, total: valid.length, past }
}

/* -------------------------------------------------------------- requests */

async function listProjects(config, fetchImpl) {
  const data = await call(config, fetchImpl, 'GET', '/project')
  return Array.isArray(data) ? data : []
}

async function ensureProject(config, fetchImpl) {
  const projects = await listProjects(config, fetchImpl)
  if (config.projectId) {
    const known = projects.find((item) => String(item.id) === String(config.projectId))
    if (known) return known
  }
  const named = projects.find((item) => item?.name === PROJECT_NAME && item?.closed !== true)
  if (named) return named
  const created = await call(config, fetchImpl, 'POST', '/project', {
    name: PROJECT_NAME,
    color: '#4772FA',
    viewMode: 'list',
    kind: 'TASK',
  })
  if (!created?.id) throw new Error('创建清单失败：滴答清单没有返回清单 ID')
  return created
}

async function projectTasks(config, fetchImpl, projectId) {
  const data = await call(config, fetchImpl, 'GET', `/project/${encodeURIComponent(projectId)}/data`)
  return Array.isArray(data?.tasks) ? data.tasks : []
}

async function createTask(config, fetchImpl, task) {
  const created = await call(config, fetchImpl, 'POST', '/task', task)
  if (!created?.id) throw new Error('创建任务失败：滴答清单没有返回任务 ID')
  return created
}

async function updateTask(config, fetchImpl, taskId, task) {
  return call(config, fetchImpl, 'POST', `/task/${encodeURIComponent(taskId)}`, task)
}

/* ---------------------------------------------------------------- public */

export async function status(options = {}) {
  const file = options.file ?? CONFIG_FILE
  const config = await readConfig(file)
  const region = REGIONS[config.region] ?? REGIONS.cn
  return {
    ok: true,
    connected: Boolean(config.token),
    region: region.id,
    regionLabel: region.label,
    site: region.site,
    tokenTail: config.token ? config.token.slice(-4) : null,
    projectId: config.projectId ?? null,
    projectName: config.projectName ?? null,
    syncedCount: Object.keys(config.mapping ?? {}).length,
    lastSyncAt: config.lastSyncAt ?? null,
    lastResult: config.lastResult ?? null,
  }
}

export async function saveToken(input, options = {}) {
  const token = String(input?.token ?? '').trim()
  if (token.length < 8) throw new Error('请粘贴完整的 API 口令')
  const region = REGIONS[input?.region] ? input.region : 'cn'
  const fetchImpl = options.fetchImpl ?? fetch
  const config = { ...defaultConfig(region), token }
  try {
    await listProjects(config, fetchImpl)
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error)
    if (message.includes('口令无效')) {
      throw new Error('口令无效，或账号不属于所选区域；请切换「国内版 / 国际版」再试')
    }
    throw error
  }
  config.savedAt = new Date().toISOString()
  await writeConfig(options.file ?? CONFIG_FILE, config)
  return status(options)
}

export async function clearToken(options = {}) {
  const config = await readConfig(options.file ?? CONFIG_FILE)
  await writeConfig(
    options.file ?? CONFIG_FILE,
    { ...defaultConfig(config.region), savedAt: new Date().toISOString() },
  )
  return status(options)
}

export async function push(assignments, options = {}) {
  const file = options.file ?? CONFIG_FILE
  const fetchImpl = options.fetchImpl ?? fetch
  const nowMs = Number.isFinite(options.now) ? options.now : Date.now()
  const config = await readConfig(file)
  if (!config.token) throw new Error('尚未连接滴答清单：请先粘贴 API 口令')

  const project = await ensureProject(config, fetchImpl)
  const tasks = await projectTasks(config, fetchImpl, project.id)

  // 映射里的任务不在「未完成」列表：可能被用户完成了，也可能被删了。
  // 完成的跳过（不重建），404 的留给下一次同步重建。
  const doneKeys = new Set()
  const missing = []
  for (const [key, mapped] of Object.entries(config.mapping ?? {})) {
    if (!mapped?.taskId) continue
    if (tasks.some((task) => String(task.id) === String(mapped.taskId))) continue
    missing.push({ key, taskId: String(mapped.taskId) })
  }
  for (const entry of missing.slice(0, 20)) {
    try {
      const task = await call(
        config,
        fetchImpl,
        'GET',
        `/project/${encodeURIComponent(project.id)}/task/${encodeURIComponent(entry.taskId)}`,
      )
      if (Number(task?.status) === 2) doneKeys.add(entry.key)
    } catch {
      // 404：任务被删了，下次同步会重建；其他错误忽略。
    }
  }

  const plan = planPush({
    assignments,
    tasks,
    mapping: config.mapping,
    projectId: project.id,
    nowMs,
    doneKeys,
  })

  const mapping = { ...config.mapping }
  const errors = []
  let created = 0
  let updated = 0

  for (const entry of plan.create) {
    try {
      const task = await createTask(config, fetchImpl, entry.task)
      mapping[entry.key] = { taskId: String(task.id), projectId: String(project.id), due: entry.task.dueDate }
      created += 1
    } catch (error) {
      errors.push(error instanceof Error ? error.message : String(error))
    }
  }

  for (const entry of plan.update) {
    try {
      await updateTask(
        config,
        fetchImpl,
        entry.taskId,
        buildUpdate(entry.task, entry.assignment, project.id, nowMs),
      )
      mapping[entry.key] = { taskId: String(entry.taskId), projectId: String(project.id), due: entry.due }
      updated += 1
    } catch (error) {
      errors.push(error instanceof Error ? error.message : String(error))
    }
  }

  for (const entry of plan.adopt) {
    mapping[entry.key] = { taskId: String(entry.taskId), projectId: String(project.id), due: entry.due }
  }

  const result = {
    created,
    updated,
    adopted: plan.adopt.length,
    skipped: plan.skip.length,
    skippedPast: plan.past,
    total: plan.total,
    errors: errors.slice(0, 3),
  }

  config.projectId = String(project.id)
  config.projectName = project.name ?? PROJECT_NAME
  config.mapping = mapping
  config.lastSyncAt = new Date().toISOString()
  config.lastResult = result
  await writeConfig(file, config)

  return {
    ok: true,
    projectId: config.projectId,
    projectName: config.projectName,
    ...result,
  }
}
