import { cookies } from 'next/headers'
import { getContainer } from '@/infrastructure/container'
import { createSessionToken, isAdminEmail, SESSION_COOKIE } from '@/infrastructure/auth/session'
import { handle } from '@/presentation/http/handle'
import { loginSchema } from '@/presentation/http/schemas'
import { sessionCookieOptions } from '../cookie'

/**
 * Signs in with email and password. Sets the session cookie, and also returns the token so the desktop app
 * can publish to this server with `Authorization: Bearer <token>`.
 */
export async function POST(request: Request) {
  return handle(async () => {
    const input = loginSchema.parse(await request.json())
    const user = await getContainer().signIn.execute(input)
    const admin = isAdminEmail(user.email)
    const token = await createSessionToken({ userId: user.id, admin })
    ;(await cookies()).set(SESSION_COOKIE, token, sessionCookieOptions)
    return Response.json({ ok: true, admin, name: user.name, email: user.email, token })
  })
}
