/**
 * MOCKUP ONLY admin access, on top of the demo account (see demo-account.ts): one administrator,
 * set with ADMIN_EMAIL and ADMIN_PASSWORD on the server. Without both, nobody is an admin and the
 * catalogue tools stay hidden. Replace with Supabase Auth roles before real users.
 *
 * The admin cookie holds a hash of the admin password, so it cannot be made up without knowing it.
 * Kept free of `server-only` and Node APIs because proxy.ts (edge) uses it.
 */
export const ADMIN_COOKIE = 'muat_admin'

const env = (name: string) => process.env[name]?.trim() || undefined

export function adminConfigured(): boolean {
  return Boolean(env('ADMIN_EMAIL') && env('ADMIN_PASSWORD'))
}

export function isAdminCredentials(email: string, password: string): boolean {
  const adminEmail = env('ADMIN_EMAIL')?.toLowerCase()
  const adminPassword = env('ADMIN_PASSWORD')
  return Boolean(adminEmail && adminPassword && email === adminEmail && password === adminPassword)
}

/** Cookie value for the admin session: SHA-256 of the admin password with a fixed label. */
export async function adminToken(): Promise<string | null> {
  const password = env('ADMIN_PASSWORD')
  if (!password || !env('ADMIN_EMAIL')) return null
  const bytes = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`muat-admin:${password}`))
  return Array.from(new Uint8Array(bytes), b => b.toString(16).padStart(2, '0')).join('')
}

export async function isAdminToken(value: string | undefined): Promise<boolean> {
  if (!value) return false
  const expected = await adminToken()
  return expected !== null && value === expected
}
