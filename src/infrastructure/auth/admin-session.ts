import 'server-only'
import { cookies } from 'next/headers'
import { ADMIN_COOKIE, isAdminToken } from './admin'

/** Whether this request carries a valid admin session. */
export async function isAdmin(): Promise<boolean> {
  return isAdminToken((await cookies()).get(ADMIN_COOKIE)?.value)
}

/** 403 unless the request is from the administrator. proxy.ts checks too; this is the second lock. */
export async function forbiddenUnlessAdmin(): Promise<Response | null> {
  return (await isAdmin()) ? null : Response.json({ error: 'Only administrators can do this' }, { status: 403 })
}
