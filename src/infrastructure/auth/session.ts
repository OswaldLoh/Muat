/**
 * Signed session token: `<userId>.<expiresAtSeconds>.<a|u>.<hmac>`. `a` marks an administrator.
 * HMAC-SHA256 with AUTH_SECRET, so it works in proxy.ts (Web Crypto) as well as in route handlers.
 * Kept free of `server-only` and Node APIs because proxy.ts imports it.
 */
export const SESSION_COOKIE = 'muat_session'
export const SESSION_MAX_AGE_SECONDS = 60 * 60 * 24 * 30

export type Session = { userId: string; admin: boolean }

/** Development fallback so `npm run dev` works with an empty .env; a production server must set AUTH_SECRET. */
const DEV_SECRET = 'muat-dev-only-secret-do-not-use-in-production'

function secret(): string {
  const value = process.env.AUTH_SECRET?.trim()
  if (value) {
    if (value.length < 16) throw new Error('AUTH_SECRET must be at least 16 characters')
    return value
  }
  if (process.env.NODE_ENV === 'production') throw new Error('AUTH_SECRET is not set. Add a long random string to the server environment.')
  return DEV_SECRET
}

const hex = (bytes: ArrayBuffer) => Array.from(new Uint8Array(bytes), b => b.toString(16).padStart(2, '0')).join('')

async function sign(payload: string): Promise<string> {
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(secret()), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign'])
  return hex(await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(payload)))
}

function sameString(a: string, b: string): boolean {
  if (a.length !== b.length) return false
  let diff = 0
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i)
  return diff === 0
}

export async function createSessionToken(session: Session, nowMs: number = Date.now()): Promise<string> {
  const payload = `${session.userId}.${Math.floor(nowMs / 1000) + SESSION_MAX_AGE_SECONDS}.${session.admin ? 'a' : 'u'}`
  return `${payload}.${await sign(payload)}`
}

/** The session a token carries, or null when it is missing, malformed, forged or expired. */
export async function readSessionToken(token: string | undefined | null, nowMs: number = Date.now()): Promise<Session | null> {
  if (!token) return null
  const parts = token.split('.')
  if (parts.length !== 4) return null
  const [userId, expires, flag, mac] = parts
  if (!/^[A-Za-z0-9-]{8,64}$/.test(userId) || (flag !== 'a' && flag !== 'u') || !/^\d{1,12}$/.test(expires)) return null
  if (Number(expires) * 1000 < nowMs) return null
  if (!sameString(mac, await sign(`${userId}.${expires}.${flag}`))) return null
  return { userId, admin: flag === 'a' }
}

/** Comma-separated ADMIN_EMAILS in the server environment: those accounts get the catalogue tools. */
export function isAdminEmail(email: string): boolean {
  return (process.env.ADMIN_EMAILS ?? '')
    .split(',')
    .map(e => e.trim().toLowerCase())
    .filter(Boolean)
    .includes(email.trim().toLowerCase())
}
