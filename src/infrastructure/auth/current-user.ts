import 'server-only'
import { cookies } from 'next/headers'
import { UnauthorizedError } from '@/application/errors'
import type { Actor } from '@/domain/user/user'
import { SESSION_COOKIE, verifySession, type Session } from './session'

/** The signed-in session for this request, or null. */
export async function currentSession(): Promise<Session | null> {
  return verifySession((await cookies()).get(SESSION_COOKIE)?.value)
}

/** Who is making this request. Throws UnauthorizedError (401) without a valid session. */
export async function requireActor(): Promise<Actor> {
  const session = await currentSession()
  if (!session) throw new UnauthorizedError()
  return { id: session.sub, role: session.role }
}

/** Whether this request is from an administrator. */
export async function isAdmin(): Promise<boolean> {
  return (await currentSession())?.role === 'admin'
}

/** 403 unless the request is from an administrator. proxy.ts checks too; this is the second lock. */
export async function forbiddenUnlessAdmin(): Promise<Response | null> {
  return (await isAdmin()) ? null : Response.json({ error: 'Only administrators can do this' }, { status: 403 })
}
