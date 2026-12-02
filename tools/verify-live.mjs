/**
 * Live verification: load the sessions the plugin saved and run the current
 * adapter files against the real platforms. Prints counts and a few rows; it
 * never prints cookies or account identifiers.
 *
 *   node tools/verify-live.mjs [chaoxing] [yuketang] ...
 */

import { readFile } from 'node:fs/promises'
import { homedir } from 'node:os'
import path from 'node:path'

const SESSIONS = path.join(homedir(), '.dsh', 'storages', 'dsh-deadlines', 'sessions.json')

const adapters = {
  chaoxing: await import('../lib/adapters/chaoxing.js'),
  yuketang: await import('../lib/adapters/yuketang.js'),
  zhihuishu: await import('../lib/adapters/zhihuishu.js'),
  educoder: await import('../lib/adapters/educoder.js'),
}

const sessions = JSON.parse(await readFile(SESSIONS, 'utf8').catch(() => '{}'))
const wanted = process.argv.slice(2).filter((arg) => arg in adapters)
const targets = wanted.length > 0 ? wanted : Object.keys(adapters)

const now = new Date()
for (const platform of targets) {
  const adapter = adapters[platform]
  const session = sessions[platform]
  if (!session?.cookies) {
    console.log(`\n== ${platform}: no saved session`)
    continue
  }
  try {
    const result = await adapter.fetchAll({
      cookies: session.cookies,
      account: session.account,
      baseUrl: platform === 'yuketang' ? 'https://www.yuketang.cn' : undefined,
      now,
    })
    const rows = Array.isArray(result.assignments) ? result.assignments : []
    console.log(`\n== ${platform}: ${rows.length} assignments${result.warning ? ` (${result.warning})` : ''}`)
    for (const row of rows.slice(0, 8)) {
      console.log(
        `   ${row.deadline ?? 'no-deadline'}  ${row.status.padEnd(11)} ${row.courseName.slice(0, 18)} | ${row.title}`,
      )
    }
  } catch (error) {
    console.log(`\n== ${platform}: FAILED — ${error.message}`)
  }
}
