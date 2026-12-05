import { cookies } from 'next/headers'
import { getContainer } from '@/infrastructure/container'
import { SESSION_COOKIE, sessionCookieOptions, signSession } from '@/infrastructure/auth/session'
import { handle } from '@/presentation/http/handle'
import { signUpSchema } from '@/presentation/http/schemas'

/** Creates an account and signs the new user in. */
export async function POST(request: Request) {
  return handle(async () => {
    const input = signUpSchema.parse(await request.json())
    const user = await getContainer().signUp.execute(input)
    ;(await cookies()).set(SESSION_COOKIE, await signSession(user), sessionCookieOptions)
    return Response.json({ ok: true }, { status: 201 })
  })
}
