/**
 * dsh-deadlines — Host entry.
 *
 * Registers this package's routes and the refresh timer. The route bodies live
 * in `lib/host.js`, which is imported through a cache-busting URL so edits reach
 * the running DSH on the next request instead of waiting for a restart.
 */

import { stat } from 'node:fs/promises'

const ROUTE = '/dsh-deadlines/api'
const HOST_FILE = './lib/host.js'

const DEFAULTS = {
  refreshMinutes: 30,
  devReload: false,
  yuketangBaseUrl: 'https://www.yuketang.cn',
  educoderLogin: '',
  educoderPassword: '',
  disabled: [],
}

const ROUTES = [
  '/snapshot',
  '/refresh',
  '/login/start',
  '/login/poll',
  '/login/password',
  '/login/sms/send',
  '/login/sms/verify',
  '/logout',
  '/manual/add',
  '/manual/delete',
  '/ticktick/status',
  '/ticktick/token',
  '/ticktick/push',
  '/config',
]

let loaded = null

async function host() {
  let stamp = '0'
  try {
    stamp = String((await stat(new URL(HOST_FILE, import.meta.url))).mtimeMs)
  } catch {
    // A missing module reports through the request handler.
  }
  if (loaded !== null && loaded.stamp === stamp) return loaded.mod
  const mod = await import(new URL(`${HOST_FILE}?v=${stamp}`, import.meta.url).href)
  loaded = { stamp, mod }
  return mod
}

export const inject = ['webServer']

export function apply(ctx, config = {}) {
  const settings = { ...DEFAULTS, ...config }

  ctx.effect(() => {
    const period = Math.max(5, Number(settings.refreshMinutes) || 30) * 60_000
    const tick = async () => {
      try {
        const mod = await host()
        await mod.refresh(settings)
      } catch (error) {
        ctx.logger?.warn?.(`deadlines refresh failed: ${error instanceof Error ? error.message : String(error)}`)
      }
    }
    const timer = setInterval(tick, period)
    if (typeof timer.unref === 'function') timer.unref()
    tick()
    return () => clearInterval(timer)
  }, 'deadlines: scheduler')

  for (const name of ROUTES) {
    ctx.effect(
      () =>
        ctx.webServer.register({
          kind: 'exact',
          path: `${ROUTE}${name}`,
          handler: async (request, response) => {
            try {
              const mod = await host()
              await mod.handle(name, request, response, settings)
            } catch (error) {
              try {
                response.writeHead(500, { 'content-type': 'application/json; charset=utf-8' })
                response.end(
                  JSON.stringify({
                    ok: false,
                    error: error instanceof Error ? error.message : String(error),
                  }),
                )
              } catch {
                // The response is already gone.
              }
            }
          },
        }),
      `deadlines: ${name}`,
    )
  }
}
