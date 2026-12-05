import { handle } from '@/presentation/http/handle'
import { isAdmin } from '@/infrastructure/auth/admin-session'

/** Who is signed in: for now only whether they are the administrator. */
export async function GET() {
  return handle(async () => Response.json({ admin: await isAdmin() }))
}
