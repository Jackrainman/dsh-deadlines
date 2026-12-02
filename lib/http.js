/** Small HTTP helpers shared by the platform adapters. */

export const UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36'

/** Join a cookie object into a Cookie header value. */
export function cookieHeader(jar) {
  if (jar === undefined || jar === null) return ''
  return Object.entries(jar)
    .filter(([, value]) => value !== undefined && value !== null && String(value) !== '')
    .map(([name, value]) => `${name}=${value}`)
    .join('; ')
}

/** Parse `Set-Cookie` lines into a flat name -> value object. */
export function parseSetCookies(lines) {
  const out = {}
  for (const line of lines ?? []) {
    const pair = String(line).split(';')[0]
    const index = pair.indexOf('=')
    if (index <= 0) continue
    out[pair.slice(0, index).trim()] = pair.slice(index + 1).trim()
  }
  return out
}

/** Merge newly received cookies into a jar (in place) and return it. */
export function absorb(jar, setCookies) {
  const fresh = parseSetCookies(setCookies)
  for (const [name, value] of Object.entries(fresh)) {
    if (value === '' || value === 'deleted') delete jar[name]
    else jar[name] = value
  }
  return jar
}

/**
 * Perform one request.
 * @returns {Promise<{status:number, headers:Headers, text:string, setCookies:string[], url:string}>}
 */
export async function request(url, options = {}) {
  const method = options.method ?? 'GET'
  const headers = { 'user-agent': UA, ...(options.headers ?? {}) }
  const cookie = cookieHeader(options.cookies)
  if (cookie !== '') headers.cookie = cookie
  const timeoutMs = options.timeoutMs ?? 30_000
  const response = await fetch(url, {
    method,
    headers,
    body: options.body,
    redirect: options.redirect ?? 'follow',
    signal: options.signal ?? AbortSignal.timeout(timeoutMs),
  })
  const buffer = options.binary === true ? Buffer.from(await response.arrayBuffer()) : null
  const text = buffer === null ? await response.text() : ''
  const setCookies =
    typeof response.headers.getSetCookie === 'function' ? response.headers.getSetCookie() : []
  return { status: response.status, headers: response.headers, text, buffer, setCookies, url: response.url }
}

/** Parse a JSON body, returning null instead of throwing. */
export function tryJson(text) {
  try {
    return JSON.parse(text)
  } catch {
    return null
  }
}

/** Form-encode a flat object. */
export function formBody(values) {
  const params = new URLSearchParams()
  for (const [key, value] of Object.entries(values)) {
    if (value !== undefined && value !== null) params.set(key, String(value))
  }
  return params.toString()
}

/**
 * 平台返回的是北京时间，不跟随运行机器的时区。
 * 用 UTC-8 构造，服务器在 UTC 时也不会把截止时间算错。
 */
export function beijingTime(year, month, day, hour = 0, minute = 0, second = 0) {
  return new Date(Date.UTC(year, month - 1, day, hour - 8, minute, second))
}

/** Accept either an absolute URL or a path relative to `base`. */
export function absolute(base, path) {
  try {
    return new URL(path, base).href
  } catch {
    return path
  }
}
