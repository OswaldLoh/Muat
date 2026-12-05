import { cookies } from 'next/headers'
import { ADMIN_COOKIE, adminToken, isAdminCredentials } from '@/infrastructure/auth/admin'
import { isDemoCredentials, SESSION_COOKIE, SESSION_VALUE } from '@/infrastructure/auth/demo-account'
import { handle } from '@/presentation/http/handle'
import { loginSchema } from '@/presentation/http/schemas'

const cookieOptions = {
  httpOnly: true,
  sameSite: 'lax' as const,
  secure: process.env.NODE_ENV === 'production',
  path: '/',
  maxAge: 60 * 60 * 24 * 7,
}

/** Mock sign-in against the hard-coded demo account, or the administrator set in env (admin.ts). */
export async function POST(request: Request) {
  return handle(async () => {
    const { email, password } = loginSchema.parse(await request.json())
    const admin = isAdminCredentials(email, password)
    if (!admin && !isDemoCredentials(email, password)) {
      return Response.json({ error: 'Email or password is incorrect' }, { status: 401 })
    }
    const jar = await cookies()
    // The administrator also uses the shared demo workspace, plus the catalogue tools.
    jar.set(SESSION_COOKIE, SESSION_VALUE, cookieOptions)
    const token = admin ? await adminToken() : null
    if (token) jar.set(ADMIN_COOKIE, token, cookieOptions)
    else jar.delete(ADMIN_COOKIE)
    return Response.json({ ok: true, admin: Boolean(token) })
  })
}
