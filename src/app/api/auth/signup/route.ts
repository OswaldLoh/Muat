import { cookies } from 'next/headers'
import { getContainer } from '@/infrastructure/container'
import { createSessionToken, isAdminEmail, SESSION_COOKIE } from '@/infrastructure/auth/session'
import { handle } from '@/presentation/http/handle'
import { signupSchema } from '@/presentation/http/schemas'
import { sessionCookieOptions } from '../cookie'

/** Creates an account and signs it in. */
export async function POST(request: Request) {
  return handle(async () => {
    const input = signupSchema.parse(await request.json())
    const user = await getContainer().signUp.execute(input)
    const admin = isAdminEmail(user.email)
    const token = await createSessionToken({ userId: user.id, admin })
    ;(await cookies()).set(SESSION_COOKIE, token, sessionCookieOptions)
    return Response.json({ ok: true, admin, name: user.name, email: user.email, token }, { status: 201 })
  })
}
