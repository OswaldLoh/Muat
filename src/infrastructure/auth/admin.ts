import { DEMO_ACCOUNT } from './demo-account'

/**
 * MOCKUP ONLY admin access. The demo account (aina@muat.my) is an administrator, so the catalogue
 * tools can be shown without extra setup. Optionally a separate administrator can be set with
 * ADMIN_EMAIL and ADMIN_PASSWORD on the server. Replace with Supabase Auth roles before real users:
 * the demo password is public, so anyone can use the admin tools today.
 *
 * The admin cookie holds a hash, checked in proxy.ts and in each admin route.
 * Kept free of `server-only` and Node APIs because proxy.ts (edge) uses it.
 */
export const ADMIN_COOKIE = 'muat_admin'

const env = (name: string) => process.env[name]?.trim() || undefined

const envAdmin = () => {
  const email = env('ADMIN_EMAIL')?.toLowerCase()
  const password = env('ADMIN_PASSWORD')
  return email && password ? { email, password } : null
}

export function isAdminCredentials(email: string, password: string): boolean {
  if (email === DEMO_ACCOUNT.email && password === DEMO_ACCOUNT.password) return true
  const admin = envAdmin()
  return Boolean(admin && email === admin.email && password === admin.password)
}

/** Cookie value for the admin session: SHA-256 of the admin secret (ADMIN_PASSWORD, else the demo password). */
export async function adminToken(): Promise<string> {
  const secret = envAdmin()?.password ?? DEMO_ACCOUNT.password
  const bytes = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`muat-admin:${secret}`))
  return Array.from(new Uint8Array(bytes), b => b.toString(16).padStart(2, '0')).join('')
}

export async function isAdminToken(value: string | undefined): Promise<boolean> {
  return Boolean(value) && value === (await adminToken())
}
