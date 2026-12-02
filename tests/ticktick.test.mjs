/**
 * 滴答清单单向同步的离线测试：不联网，全部用假 fetch 与临时配置文件。
 *   node tests/ticktick.test.mjs
 */

import assert from 'node:assert/strict'
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'

import {
  buildTask,
  clearToken,
  formatDue,
  normalizeTitle,
  planPush,
  priorityFor,
  push,
  remindersFor,
  saveToken,
  status,
} from '../lib/ticktick.js'

let passed = 0
let failed = 0

async function check(name, fn) {
  try {
    await fn()
    passed += 1
    console.log(`  ok  ${name}`)
  } catch (error) {
    failed += 1
    console.error(`FAIL  ${name}`)
    console.error(`      ${error instanceof Error ? error.message : String(error)}`)
  }
}

function reply(statusCode, body) {
  return {
    ok: statusCode >= 200 && statusCode < 300,
    status: statusCode,
    text: async () => (body === undefined ? '' : JSON.stringify(body)),
  }
}

/** Minimal fake Open API: routes by method + path, records every call. */
function fakeApi(routes) {
  const calls = []
  const fetchImpl = async (url, init = {}) => {
    const { pathname } = new URL(url)
    const method = init.method ?? 'GET'
    calls.push({ method, pathname, body: init.body ? JSON.parse(init.body) : undefined })
    const key = `${method} ${pathname}`
    const handler = routes[key]
    if (handler === undefined) throw new Error(`unexpected request ${key}`)
    return typeof handler === 'function' ? handler(init) : handler
  }
  return { fetchImpl, calls }
}

const NOW = Date.parse('2026-11-30T10:00:00+08:00')
const later = (days) => new Date(NOW + days * 86_400_000).toISOString()
const soon = (hours) => new Date(NOW + hours * 3_600_000).toISOString()

function assignment(overrides) {
  return {
    id: 'a1',
    platform: 'chaoxing',
    title: '第一章作业',
    course: '高等数学',
    deadline: later(5),
    status: 'unsubmitted',
    detailUrl: 'https://mooc1.chaoxing.com/work/1',
    ...overrides,
  }
}

const tempDirs = []

async function tempFile() {
  const dir = await mkdtemp(path.join(tmpdir(), 'dsh-tt-'))
  tempDirs.push(dir)
  return path.join(dir, 'ticktick.json')
}

/* ------------------------------------------------------------- pure bits */

await check('normalizeTitle 忽略括号、空白与标点', () => {
  assert.equal(normalizeTitle('【高数】 第一章 · 作业'), normalizeTitle('高数第一章作业'))
  assert.notEqual(normalizeTitle('第一章作业'), normalizeTitle('第二章作业'))
})

await check('priorityFor：24h 内 5，72h 内 3，其余 1', () => {
  assert.equal(priorityFor(NOW + 3_600_000, NOW), 5)
  assert.equal(priorityFor(NOW + 48 * 3_600_000, NOW), 3)
  assert.equal(priorityFor(NOW + 10 * 86_400_000, NOW), 1)
})

await check('remindersFor：远期提前一天，近期提前两小时', () => {
  assert.deepEqual(remindersFor(NOW + 5 * 86_400_000, NOW), ['TRIGGER:P1DT0H0M0S', 'TRIGGER:PT0S'])
  assert.deepEqual(remindersFor(NOW + 5 * 3_600_000, NOW), ['TRIGGER:PT2H', 'TRIGGER:PT0S'])
  assert.deepEqual(remindersFor(NOW + 3_600_000, NOW), ['TRIGGER:PT0S'])
})

await check('formatDue 按北京时间输出 +0800', () => {
  assert.equal(formatDue('2026-12-01T23:59:00+08:00'), '2026-12-01T23:59:00+0800')
  assert.equal(formatDue('2026-12-01T16:00:00Z'), '2026-12-02T00:00:00+0800')
  assert.equal(formatDue('not-a-date'), null)
})

await check('buildTask 带平台、课程、截止、链接与提醒', () => {
  const task = buildTask(assignment(), 'p1', NOW)
  assert.equal(task.projectId, 'p1')
  assert.equal(task.timeZone, 'Asia/Shanghai')
  assert.equal(task.dueDate, formatDue(later(5)))
  assert.equal(task.priority, 1)
  assert.deepEqual(task.reminders, ['TRIGGER:P1DT0H0M0S', 'TRIGGER:PT0S'])
  assert.match(task.content, /平台：学习通/)
  assert.match(task.content, /课程：高等数学/)
  assert.match(task.content, /截止：/)
  assert.match(task.content, /https:\/\/mooc1\.chaoxing\.com\/work\/1/)
})

await check('buildTask 标题超长会截断', () => {
  const task = buildTask(assignment({ title: 'x'.repeat(300) }), 'p1', NOW)
  assert.equal(task.title.length, 180)
})

await check('buildTask 手动任务标成「手动添加」，默认科目写「未知」', () => {
  const task = buildTask(
    {
      platform: 'manual',
      title: '实验报告 3',
      courseName: '未知',
      deadline: new Date(NOW + 5 * 86_400_000).toISOString(),
      status: 'unsubmitted',
    },
    'p1',
    NOW,
  )
  assert.match(task.content, /平台：手动添加/)
  assert.match(task.content, /课程：未知/)
  const noDue = buildTask(
    { platform: 'manual', title: '无截止任务', courseName: '未知', deadline: null, status: 'unsubmitted' },
    'p1',
    NOW,
  )
  assert.equal(noDue.dueDate, null)
})

/* ------------------------------------------------------------- planPush */

await check('planPush 只新建缺失的，已映射且时间不变的跳过，时间变了更新', () => {
  const a = assignment({ id: 'a1', title: '新作业' })
  const b = assignment({ id: 'b1', title: '已同步作业' })
  const c = assignment({ id: 'c1', title: '改期作业' })
  const d = assignment({ id: 'd1', title: '已交作业', status: 'submitted' })
  const e = assignment({ id: 'e1', title: '已截止作业', deadline: new Date(NOW - 86_400_000).toISOString() })
  const tasks = [
    { id: 't2', title: '已同步作业', content: '平台：学习通' },
    { id: 't3', title: '改期作业', content: '平台：学习通' },
  ]
  const mapping = {
    'chaoxing:b1': { taskId: 't2', due: formatDue(b.deadline) },
    'chaoxing:c1': { taskId: 't3', due: '2026-01-01T00:00:00+0800' },
  }
  const plan = planPush({
    assignments: [a, b, c, d, e],
    tasks,
    mapping,
    projectId: 'p1',
    nowMs: NOW,
  })
  assert.equal(plan.create.length, 1)
  assert.equal(plan.create[0].assignment.id, 'a1')
  assert.equal(plan.update.length, 1)
  assert.equal(plan.update[0].taskId, 't3')
  assert.equal(plan.skip.length, 1)
  assert.equal(plan.skip[0].key, 'chaoxing:b1')
  assert.equal(plan.past, 1)
  assert.equal(plan.total, 3)
})

await check('planPush 认领标题相同、平台标记不冲突的旧任务，不重复建', () => {
  const a = assignment({ id: 'f1', title: '第四章作业' })
  const tasks = [{ id: 't9', title: '第四章作业', content: '平台：学习通\n手动建的' }]
  const plan = planPush({ assignments: [a], tasks, mapping: {}, projectId: 'p1', nowMs: NOW })
  assert.equal(plan.create.length, 0)
  assert.equal(plan.adopt.length, 1)
  assert.equal(plan.adopt[0].taskId, 't9')

  const other = assignment({ id: 'f2', title: '第四章作业', platform: 'yuketang' })
  const clash = planPush({ assignments: [other], tasks, mapping: {}, projectId: 'p1', nowMs: NOW })
  assert.equal(clash.create.length, 1, '平台标记不同不能认领')
})

await check('planPush 已完成的映射任务不再重建', () => {
  const a = assignment({ id: 'g1', title: '做完的作业' })
  const plan = planPush({
    assignments: [a],
    tasks: [],
    mapping: { 'chaoxing:g1': { taskId: 't7', due: formatDue(a.deadline) } },
    projectId: 'p1',
    nowMs: NOW,
    doneKeys: new Set(['chaoxing:g1']),
  })
  assert.equal(plan.create.length, 0)
  assert.equal(plan.skip[0].reason, 'completed')
})

/* ---------------------------------------------------------------- push */

await check('push 端到端：建清单、建任务、认领旧任务、写映射', async () => {
  const file = await tempFile()
  await writeFile(
    file,
    JSON.stringify({ token: 'dp_test_token_1234', region: 'cn', mapping: {} }),
    { mode: 0o600 },
  )
  const api = fakeApi({
    'GET /open/v1/project': reply(200, [{ id: 'p1', name: '作业截止' }]),
    'GET /open/v1/project/p1/data': reply(200, {
      tasks: [{ id: 't1', title: '已有作业', content: '平台：学习通' }],
    }),
    'POST /open/v1/task': reply(200, { id: 'tNew', projectId: 'p1' }),
  })
  const result = await push(
    [
      assignment({ id: 'n1', title: '新作业' }),
      assignment({ id: 'n2', title: '已有作业' }),
    ],
    { file, fetchImpl: api.fetchImpl, now: NOW },
  )
  assert.equal(result.created, 1)
  assert.equal(result.adopted, 1)
  assert.equal(result.skipped, 1)
  assert.equal(result.total, 2)
  assert.equal(result.projectName, '作业截止')

  const config = JSON.parse(await readFile(file, 'utf8'))
  assert.equal(config.mapping['chaoxing:n1'].taskId, 'tNew')
  assert.equal(config.mapping['chaoxing:n2'].taskId, 't1')
  assert.equal(config.lastResult.created, 1)

  const created = api.calls.find((call) => call.method === 'POST' && call.pathname.endsWith('/task'))
  assert.equal(created.body.projectId, 'p1')
  assert.equal(created.body.dueDate, formatDue(later(5)))
  assert.ok(Array.isArray(created.body.reminders))
})

await check('push 更新改期任务，不重复创建', async () => {
  const file = await tempFile()
  await writeFile(
    file,
    JSON.stringify({
      token: 'dp_test_token_1234',
      region: 'cn',
      projectId: 'p1',
      projectName: '作业截止',
      mapping: {
        'chaoxing:u1': { taskId: 't5', projectId: 'p1', due: '2026-01-01T00:00:00+0800' },
      },
    }),
    { mode: 0o600 },
  )
  const api = fakeApi({
    'GET /open/v1/project': reply(200, [{ id: 'p1', name: '作业截止' }]),
    'GET /open/v1/project/p1/data': reply(200, {
      tasks: [
        {
          id: 't5',
          title: '改期作业',
          content: '平台：学习通',
          desc: '手动备注',
          priority: 5,
          reminders: ['TRIGGER:PT0S'],
          tags: ['作业'],
          sortOrder: 123,
        },
      ],
    }),
    'POST /open/v1/task/t5': reply(200, { id: 't5', projectId: 'p1' }),
  })
  const result = await push([assignment({ id: 'u1', title: '改期作业' })], {
    file,
    fetchImpl: api.fetchImpl,
    now: NOW,
  })
  assert.equal(result.created, 0)
  assert.equal(result.updated, 1)
  const update = api.calls.find((call) => call.method === 'POST')
  assert.equal(update.body.id, 't5')
  assert.equal(update.body.projectId, 'p1')
  assert.equal(update.body.dueDate, formatDue(later(5)))
  assert.equal(update.body.priority, 5, '用户在四象限里调过的优先级不能被同步改回去')
  assert.deepEqual(update.body.reminders, ['TRIGGER:PT0S'])
  assert.deepEqual(update.body.tags, ['作业'])
  assert.equal(update.body.desc, '手动备注')
  assert.equal(update.body.sortOrder, 123)
})

await check('push 没有口令时报中文错误', async () => {
  const file = await tempFile()
  await assert.rejects(() => push([], { file, now: NOW }), /尚未连接滴答清单/)
})

/* ------------------------------------------------------------ token I/O */

await check('saveToken 401 时提示区域/口令，不落盘', async () => {
  const file = await tempFile()
  const api = fakeApi({ 'GET /open/v1/project': reply(401, { error: 'unauthorized' }) })
  await assert.rejects(
    () => saveToken({ token: 'dp_bad_token_9999', region: 'cn' }, { file, fetchImpl: api.fetchImpl }),
    /区域|口令无效/,
  )
  await assert.rejects(() => readFile(file, 'utf8'), /ENOENT/)
})

await check('saveToken 成功后 status 只回后四位，clearToken 保留区域', async () => {
  const file = await tempFile()
  const api = fakeApi({ 'GET /open/v1/project': reply(200, []) })
  const saved = await saveToken({ token: 'dp_live_token_abcd', region: 'intl' }, { file, fetchImpl: api.fetchImpl })
  assert.equal(saved.connected, true)
  assert.equal(saved.region, 'intl')
  assert.equal(saved.tokenTail, 'abcd')
  assert.equal(JSON.stringify(saved).includes('dp_live_token'), false)

  const cleared = await clearToken({ file })
  assert.equal(cleared.connected, false)
  assert.equal(cleared.region, 'intl')
  const config = JSON.parse(await readFile(file, 'utf8'))
  assert.equal(config.token, '')
})

await check('status 没有配置时 connected=false 且不抛错', async () => {
  const file = await tempFile()
  const value = await status({ file })
  assert.equal(value.connected, false)
  assert.equal(value.region, 'cn')
  assert.equal(value.syncedCount, 0)
})

/* --------------------------------------------------------------- cleanup */

for (const dir of tempDirs) {
  await rm(dir, { recursive: true, force: true })
}

console.log(`\n${passed} passed, ${failed} failed`)
if (failed > 0) process.exit(1)
