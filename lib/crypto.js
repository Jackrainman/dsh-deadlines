/** AES-128-CBC + PKCS#7, used by Zhihuishu's encrypted query envelope. */

import { createCipheriv } from 'node:crypto'

const IV = '1g3qqdh4jvbskb9x'

export const ZHIHUISHU_KEYS = {
  home: '7q9oko0vqb3la20r',
  video: 'azp53h0kft7qi78q',
  ai: 'hw2fdlwcj4cs1mx7',
  exam: 'onbfhdyvz8x7otrp',
}

/** Encrypt a JSON-serializable payload into the `secretStr` value. */
export function sealZhihuishu(payload, keyName = 'ai') {
  const key = ZHIHUISHU_KEYS[keyName]
  if (key === undefined) throw new Error(`unknown zhihuishu key: ${keyName}`)
  const cipher = createCipheriv('aes-128-cbc', Buffer.from(key, 'utf8'), Buffer.from(IV, 'utf8'))
  const plain = Buffer.from(JSON.stringify(payload), 'utf8')
  return Buffer.concat([cipher.update(plain), cipher.final()]).toString('base64')
}

/** The login services use their own key pair, not the query-envelope one. */
const LOGIN_KEY = 'bdas85990328dfpl'
const LOGIN_IV = '563216db1e1744c7'

/** AES envelope for `user.zhihuishu.com/zhsuser/*` login calls. */
export function sealZhihuishuLogin(payload) {
  const cipher = createCipheriv('aes-128-cbc', Buffer.from(LOGIN_KEY, 'utf8'), Buffer.from(LOGIN_IV, 'utf8'))
  const plain = Buffer.from(JSON.stringify(payload), 'utf8')
  return Buffer.concat([cipher.update(plain), cipher.final()]).toString('base64')
}

/**
 * The legacy passport AJAX calls are not really AES: the page's `Encrypt()` is
 * `btoa(encodeURI(plain))`, so the envelope is base64 over a URI-encoded JSON.
 */
export function legacyLoginEnvelope(payload) {
  return Buffer.from(encodeURI(JSON.stringify(payload)), 'utf8').toString('base64')
}
