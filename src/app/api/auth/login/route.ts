import { cookies } from 'next/headers'
import { isDemoCredentials, SESSION_COOKIE, SESSION_VALUE } from '@/infrastructure/auth/demo-account'
import { handle } from '@/presentation/http/handle'
import { loginSchema } from '@/presentation/http/schemas'

/** Mock sign-in against the hard-coded demo account. */
export async function POST(request: Request) {
  return handle(async () => {
    const { email, password } = loginSchema.parse(await request.json())
    if (!isDemoCredentials(email, password)) {
      return Response.json({ error: 'Email or password is incorrect' }, { status: 401 })
    }
    ;(await cookies()).set(SESSION_COOKIE, SESSION_VALUE, {
      httpOnly: true,
      sameSite: 'lax',
      secure: process.env.NODE_ENV === 'production',
      path: '/',
      maxAge: 60 * 60 * 24 * 7,
    })
    return Response.json({ ok: true })
  })
}
