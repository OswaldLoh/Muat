/**
 * MOCKUP ONLY: a single hard-coded demo account so judges can sign in. There is no user
 * database, no password hashing and no per-user data; every signed-in visitor shares the
 * same projects. Replace with Supabase Auth before real users.
 *
 * Kept free of `server-only` because proxy.ts imports the cookie name.
 */
export const DEMO_ACCOUNT = {
  email: 'aina@muat.my',
  password: 'muat2026',
} as const

export const SESSION_COOKIE = 'muat_session'
export const SESSION_VALUE = 'demo-aina'

export const isDemoCredentials = (email: string, password: string) =>
  email === DEMO_ACCOUNT.email && password === DEMO_ACCOUNT.password
