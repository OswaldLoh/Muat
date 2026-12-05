import type { UserRole } from '@/domain/user/user'

/**
 * The signed-in session: a cookie holding who the user is, signed with HMAC-SHA256 so it can't be
 * forged or edited (e.g. to claim the admin role). Checked on every request in proxy.ts and the
 * route handlers without a database call. Supabase Auth (or the local store) checks the password
 * once, at sign-in.
 *
 * Kept free of `server-only` and Node APIs because proxy.ts uses it.
 */
export const SESSION_COOKIE = 'muat_session'

/** Sessions last a week; signing in again starts a new one. */
export const SESSION_MAX_AGE_S = 60 * 60 * 24 * 7

export type Session = { sub: string; role: UserRole; name: string; email: string; exp: number }

const env = (name: string) => process.env[name]?.trim() || undefined

/**
 * SESSION_SECRET if set; otherwise derived from the Supabase service-role key (also secret, server
 * only). The development fallback is used only when neither exists (local mode).
 */
function secret(): string {
  const configured = env('SESSION_SECRET')
  if (configured) return configured
  const serviceKey = env('SUPABASE_SERVICE_ROLE_KEY')
  if (serviceKey) return `muat-session:${serviceKey}`
  if (process.env.NODE_ENV === 'production') throw new Error('Set SESSION_SECRET (or SUPABASE_SERVICE_ROLE_KEY) to sign sessions')
  return 'muat-local-development-session-secret'
}

const encoder = new TextEncoder()

function base64url(bytes: Uint8Array): string {
  let s = ''
  for (const b of bytes) s += String.fromCharCode(b)
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

function fromBase64url(s: string): Uint8Array {
  const b = atob(s.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - (s.length % 4)) % 4))
  return Uint8Array.from(b, c => c.charCodeAt(0))
}

async function key(): Promise<CryptoKey> {
  return crypto.subtle.importKey('raw', encoder.encode(secret()), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign', 'verify'])
}

export async function signSession(user: { id: string; role: UserRole; name: string; email: string }, now = Date.now()): Promise<string> {
  const session: Session = { sub: user.id, role: user.role, name: user.name, email: user.email, exp: Math.floor(now / 1000) + SESSION_MAX_AGE_S }
  const payload = base64url(encoder.encode(JSON.stringify(session)))
  const signature = new Uint8Array(await crypto.subtle.sign('HMAC', await key(), encoder.encode(payload)))
  return `${payload}.${base64url(signature)}`
}

/** The session in a cookie value, or null if it is missing, tampered with or expired. */
export async function verifySession(value: string | undefined, now = Date.now()): Promise<Session | null> {
  if (!value) return null
  const [payload, signature, extra] = value.split('.')
  if (!payload || !signature || extra !== undefined) return null
  try {
    const ok = await crypto.subtle.verify('HMAC', await key(), fromBase64url(signature) as BufferSource, encoder.encode(payload))
    if (!ok) return null
    const session = JSON.parse(new TextDecoder().decode(fromBase64url(payload))) as Session
    if (typeof session.sub !== 'string' || (session.role !== 'user' && session.role !== 'admin')) return null
    if (typeof session.exp !== 'number' || session.exp * 1000 <= now) return null
    return session
  } catch {
    return null
  }
}

export const sessionCookieOptions = {
  httpOnly: true,
  sameSite: 'lax' as const,
  secure: process.env.NODE_ENV === 'production',
  path: '/',
  maxAge: SESSION_MAX_AGE_S,
}
