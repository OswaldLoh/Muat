import { cookies } from 'next/headers'
import { ADMIN_COOKIE } from '@/infrastructure/auth/admin'
import { SESSION_COOKIE } from '@/infrastructure/auth/demo-account'

export async function POST() {
  const jar = await cookies()
  jar.delete(SESSION_COOKIE)
  jar.delete(ADMIN_COOKIE)
  return Response.json({ ok: true })
}
