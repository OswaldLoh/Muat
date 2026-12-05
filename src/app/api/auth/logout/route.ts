import { cookies } from 'next/headers'
import { SESSION_COOKIE } from '@/infrastructure/auth/session'

export async function POST() {
  const jar = await cookies()
  jar.delete(SESSION_COOKIE)
  // Left over from the single demo account; cleared so old browsers don't keep it.
  jar.delete('muat_admin')
  return Response.json({ ok: true })
}
