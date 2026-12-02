/**
 * Adapter parsing tests. They never touch the network: `fetch` is stubbed with
 * fixtures shaped like the real responses captured while building the plugin.
 *
 *   node tests/adapters.test.mjs
 */

import * as chaoxing from '../lib/adapters/chaoxing.js'
import * as yuketang from '../lib/adapters/yuketang.js'
import * as zhihuishu from '../lib/adapters/zhihuishu.js'
import * as educoder from '../lib/adapters/educoder.js'
import { createDecipheriv } from 'node:crypto'
import { legacyLoginEnvelope, sealZhihuishu, sealZhihuishuLogin } from '../lib/crypto.js'

const NOW = new Date('2026-11-29T10:00:00+08:00')

let failures = 0
function check(label, condition, detail = '') {
  if (condition) {
    console.log(`ok   ${label}`)
    return
  }
  failures += 1
  console.log(`FAIL ${label}${detail ? ` — ${detail}` : ''}`)
}

function json(body, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  })
}

function routeTable(routes) {
  return async (url, init) => {
    const target = String(url)
    for (const [pattern, handler] of routes) {
      if (pattern.test(target)) {
        const result = await handler(target, init)
        if (result instanceof Response) return result
        return json(result)
      }
    }
    throw new Error(`unstubbed request: ${target}`)
  }
}

/* --------------------------------------------------------------- chaoxing */

const chaoxingRoutes = [
  [
    /mycourse\/backclazzdata/,
    () => ({
      result: 1,
      channelList: [
        { content: { id: 1000001, cpi: 1000002, course: { data: [{ id: 1000003, name: '测试课程' }] } } },
      ],
    }),
  ],
  [
    /work\/stu-work/,
    () =>
      new Response(
        `<html><ul>
<li onclick="goTask(this);" data="https://mooc1-api.chaoxing.com/mooc-ans/android/mtaskmsgspecial?taskrefId=1&amp;courseId=1000003&amp;type=work"><span aria-label="作业名称第五章作业作业状态未提交所属课程毛概（2026年秋...）剩余时间48小时30分钟"></span></li>
<li onclick="goTask(this);" data="https://mooc1-api.chaoxing.com/mooc-ans/android/mtaskmsgspecial?taskrefId=2&amp;courseId=1000003&amp;type=work"><span aria-label="作业名称实践作业作业状态已完成所属课程毛概（2026年秋...）"></span></li>
</ul></html>`,
        { status: 200, headers: { 'content-type': 'text/html; charset=utf-8' } },
      ),
  ],
  [
    /mtaskmsgspecial/,
    () =>
      new Response('<html><h4>截止时间：12-05 23:59</h4></html>', {
        status: 200,
        headers: { 'content-type': 'text/html; charset=utf-8' },
      }),
  ],
]

globalThis.fetch = routeTable(chaoxingRoutes)
const chaoxingResult = await chaoxing.fetchAll({ cookies: {}, now: NOW })
check('chaoxing: finds two assignments', chaoxingResult.assignments.length === 2, String(chaoxingResult.assignments.length))
const openWork = chaoxingResult.assignments.find((item) => item.title === '第五章作业')
check('chaoxing: full course name mapped', openWork?.courseName === '测试课程', openWork?.courseName)
check('chaoxing: unsubmitted status', openWork?.status === 'unsubmitted', openWork?.status)
check('chaoxing: detail deadline parsed', openWork?.deadline?.startsWith('2026-12-05T15:59'), openWork?.deadline)
const finishedWork = chaoxingResult.assignments.find((item) => item.title === '实践作业')
check('chaoxing: finished stays submitted', finishedWork?.status === 'submitted', finishedWork?.status)

/* --------------------------------------------------------------- yuketang */

const futureTs = Date.parse('2026-12-08T23:59:00+08:00')
const oldTs = Date.parse('2026-10-01T23:59:00+08:00')
const recentStart = Date.parse('2026-11-20T10:00:00+08:00')
let scheduleUrl = ''
globalThis.fetch = routeTable([
  [
    /learning_list/,
    () => ({
      data: [
        { course_id: 9001001, classroom_id: 31500001, course_name: '测试课程A', classroom_name: '2026秋-测试课程A' },
        { course_id: 9001002, classroom_id: 31500002, course_name: '测试课程B', classroom_name: '2026秋-测试课程B' },
        { course_id: 9001003, classroom_id: 31500003, course_name: '旧课', classroom_name: '2025春-旧课' },
      ],
    }),
  ],
  [
    /course\/chapter\?cid=31500001/,
    () => ({
      data: {
        course_chapter: [
          {
            section_leaf_list: [
              {
                id: 91000001,
                leaf_type: 5,
                name: '第一次作业',
                score_deadline: futureTs,
                end_time: 0,
                start_time: recentStart,
                is_show: true,
                is_locked: false,
              },
              {
                id: 90000001,
                leaf_type: 5,
                name: '很久以前的作业',
                score_deadline: oldTs,
                end_time: 0,
                start_time: oldTs,
                is_show: true,
                is_locked: false,
              },
              { id: 90000002, leaf_type: 8, name: '视频课件', score_deadline: futureTs, end_time: 0 },
              {
                id: 90000003,
                leaf_type: 5,
                name: '无截止时间的作业',
                start_time: recentStart,
                is_show: true,
                is_locked: false,
              },
              {
                id: 90000004,
                leaf_type: 5,
                name: '隐藏的作业',
                score_deadline: futureTs,
                is_show: false,
                is_locked: false,
              },
              {
                id: 90000005,
                leaf_type: 5,
                name: '进行中的作业',
                score_deadline: futureTs,
                start_time: recentStart,
                is_show: true,
                is_locked: false,
              },
            ],
          },
        ],
      },
    }),
  ],
  [/v2\/api\/web\/classrooms\/31500001\?role=5/, () => ({ errcode: 0, data: { course_sign: 'TEST-SIGN' } })],
  [
    /course\/schedule\?cid=31500001/,
    (url) => {
      scheduleUrl = url
      return {
        success: true,
        data: {
          leaf_schedules: {
            91000001: { status: 4, total: 47, done: 47, score: 86 },
            90000003: { status: 2, total: 2, done: 2, score: 0 },
            90000005: { status: 2, total: 3, done: 3, score: 0 },
          },
        },
      }
    },
  ],
  [/course\/chapter\?cid=31500002/, () => ({ data: { course_chapter: [{ section_leaf_list: [] }] } })],
  [/course\/chapter\?cid=31500003/, () => ({ data: { course_chapter: [] } })],
])

const yuketangResult = await yuketang.fetchAll({ cookies: {}, now: NOW })
check('yuketang: scans every course, keeps active homework', yuketangResult.assignments.length === 3, String(yuketangResult.assignments.length))
const homework = yuketangResult.assignments.find((item) => item.title.includes('第一次'))
check('yuketang: homework deadline from score_deadline', homework?.deadline?.startsWith('2026-12-08T15:59'), homework?.deadline)
check('yuketang: homework detail link is the course log', String(homework?.detailUrl).includes('/v2/web/studentLog/31500001'), homework?.detailUrl)
check('yuketang: schedule is signed', scheduleUrl.includes('sign=TEST-SIGN') && scheduleUrl.includes('is_h5=true'), scheduleUrl)
check('yuketang: submitted status from schedule', homework?.status === 'submitted', homework?.status)
check('yuketang: progress kept for the page', homework?.progress?.done === 47 && homework?.progress?.total === 47, JSON.stringify(homework?.progress))
check('yuketang: homework keeps the course name', homework?.courseName === '测试课程A', homework?.courseName)
const missingDeadline = yuketangResult.assignments.find((item) => item.title.includes('无截止时间'))
check('yuketang: homework without deadline is kept', missingDeadline?.deadline === null, String(missingDeadline?.deadline))
const inProgress = yuketangResult.assignments.find((item) => item.title.includes('进行中'))
check('yuketang: answered-all but not submitted stays unsubmitted', inProgress?.status === 'unsubmitted', inProgress?.status)
check('yuketang: stale homework is dropped', !yuketangResult.assignments.some((item) => item.title.includes('很久以前')))
check('yuketang: video leaves are ignored', !yuketangResult.assignments.some((item) => item.title.includes('视频')))
check('yuketang: hidden leaves are ignored', !yuketangResult.assignments.some((item) => item.title.includes('隐藏')))

/* ------------------------------------------------------------- zhihuishu */

globalThis.fetch = routeTable([
  [
    /home-all-course-list/,
    () => ({
      code: 200,
      data: [{ courseId: '1836696715856580608', classId: 1291, courseName: '高等数学I（A）', endTime: '2027-01-31 23:59:59' }],
    }),
  ],
  [
    /task\/taskList/,
    () => ({
      code: 200,
      data: [
        { id: 3341, taskName: '期末试卷', status: 2, endTime: '2026-12-20 23:59:00', examStatus: 7 },
        { id: 3342, taskName: '章节作业 B', status: 0, endTime: '2026-12-01 12:00:00' },
      ],
    }),
  ],
])

const zhihuishuResult = await zhihuishu.fetchAll({ cookies: {}, now: NOW })
check('zhihuishu: keeps unfinished task', zhihuishuResult.assignments.some((item) => item.title === '章节作业 B'))
check('zhihuishu: maps finished task', zhihuishuResult.assignments.find((item) => item.title === '期末试卷')?.status === 'submitted')
const chapterTask = zhihuishuResult.assignments.find((item) => item.title === '章节作业 B')
check('zhihuishu: deadline parsed as Beijing time', chapterTask?.deadline?.startsWith('2026-12-01T04:00'), chapterTask?.deadline)

/* --------------------------------------------------------------- educoder */

globalThis.fetch = routeTable([
  [
    /courses\.json/,
    () => ({ courses: [{ identifier: 'abc123', name: '数据结构' }] }),
  ],
  [
    /homework_commons\.json/,
    () => ({
      homeworks: [
        { homework_id: 4197532, name: '第 3 章 实训', end_time: '2026-12-10 23:59:00', game_count: 10, finished_game_count: 3 },
        { homework_id: 4197533, name: '无期限练习', game_count: 5, finished_game_count: 5 },
        { homework_id: 4197534, name: '补交作业', end_time: '2026-11-20 12:00:00', late_time: '2026-12-03 12:00', challenge_count: 8, finished_challenge_count: 8 },
        { homework_id: 4197535, name: '去年的作业', end_time: '2025-01-01 00:00:00', game_count: 2, finished_game_count: 2 },
      ],
    }),
  ],
])

const educoderResult = await educoder.fetchAll({ cookies: { _educoder_session: 'x' }, account: 'u', now: NOW })
check('educoder: three recent homeworks', educoderResult.assignments.length === 3, String(educoderResult.assignments.length))
const drill = educoderResult.assignments.find((item) => item.title === '第 3 章 实训')
check('educoder: end_time used as deadline', drill?.deadline?.startsWith('2026-12-10T15:59'), drill?.deadline)
check('educoder: partial progress is not submitted', drill?.status !== 'submitted', drill?.status)
const noDeadline = educoderResult.assignments.find((item) => item.title === '无期限练习')
check('educoder: missing deadline stays unknown', noDeadline?.deadline === null && noDeadline?.deadlineSource === 'unknown')
const lateWork = educoderResult.assignments.find((item) => item.title === '补交作业')
check('educoder: late window wins over end_time', lateWork?.deadline?.startsWith('2026-12-03T04:00'), lateWork?.deadline)
check('educoder: old homework filtered out', !educoderResult.assignments.some((item) => item.title === '去年的作业'))

/* -------------------------------------------------------------- envelopes */

function decrypt(base64, key, iv) {
  const decipher = createDecipheriv('aes-128-cbc', Buffer.from(key, 'utf8'), Buffer.from(iv, 'utf8'))
  return Buffer.concat([decipher.update(Buffer.from(base64, 'base64')), decipher.final()]).toString('utf8')
}

const legacy = legacyLoginEnvelope({ account: '13800000002', password: '密码123' })
check('zhihuishu legacy envelope decodes to the same JSON', JSON.parse(decodeURIComponent(Buffer.from(legacy, 'base64').toString('utf8'))).password === '密码123')

const loginEnvelope = sealZhihuishuLogin({ mobile: '13800000002', areaCode: '86', smsCode: '1234' })
check(
  'zhihuishu login envelope uses the login key pair',
  JSON.parse(decrypt(loginEnvelope, 'bdas85990328dfpl', '563216db1e1744c7')).smsCode === '1234',
)

const aiEnvelope = sealZhihuishu({ courseId: 1 }, 'ai')
check('zhihuishu query envelope still uses the AI key', JSON.parse(decrypt(aiEnvelope, 'hw2fdlwcj4cs1mx7', '1g3qqdh4jvbskb9x')).courseId === 1)

check('chaoxing AES envelope round-trips', decrypt(chaoxing.seal('13800000001'), 'u2oh6Vu^HWe4_AES', 'u2oh6Vu^HWe4_AES') === '13800000001')

process.exit(failures === 0 ? 0 : 1)


