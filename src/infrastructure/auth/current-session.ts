import 'server-only'
import { cookies, headers } from 'next/headers'
import { UnauthorizedError } from '@/application/errors'
import { readSessionToken, SESSION_COOKIE, type Session } from './session'

/**
 * The signed-in user of this request: the session cookie (browsers) or `Authorization: Bearer <token>`
 * (the desktop app publishing to the web version). Null when there is none or it is invalid.
 */
export async function currentSession(): Promise<Session | null> {
  const bearer = (await headers()).get('authorization')?.match(/^Bearer (\S+)$/i)?.[1]
  return readSessionToken(bearer ?? (await cookies()).get(SESSION_COOKIE)?.value)
}

/** The signed-in user, or UnauthorizedError (HTTP 401). proxy.ts checks too; this is the lock that knows who. */
export async function requireSession(): Promise<Session> {
  const session = await currentSession()
  if (!session) throw new UnauthorizedError('Sign in to continue')
  return session
}

/** 403 unless the signed-in user is an administrator (ADMIN_EMAILS). proxy.ts checks too. */
export async function forbiddenUnlessAdmin(): Promise<Response | null> {
  const session = await currentSession()
  return session?.admin ? null : Response.json({ error: 'Only administrators can do this' }, { status: session ? 403 : 401 })
}
