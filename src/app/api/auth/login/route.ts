import { cookies } from 'next/headers'
import { getContainer } from '@/infrastructure/container'
import { SESSION_COOKIE, sessionCookieOptions, signSession } from '@/infrastructure/auth/session'
import { handle } from '@/presentation/http/handle'
import { loginSchema } from '@/presentation/http/schemas'

/** Signs in with email and password and sets the signed session cookie. */
export async function POST(request: Request) {
  return handle(async () => {
    const { email, password } = loginSchema.parse(await request.json())
    const user = await getContainer().signIn.execute({ email, password })
    if (!user) return Response.json({ error: 'Email or password is incorrect' }, { status: 401 })
    ;(await cookies()).set(SESSION_COOKIE, await signSession(user), sessionCookieOptions)
    return Response.json({ ok: true, admin: user.role === 'admin' })
  })
}
