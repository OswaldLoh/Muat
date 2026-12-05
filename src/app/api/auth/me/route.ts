import { currentSession } from '@/infrastructure/auth/current-user'
import { handle } from '@/presentation/http/handle'

/** Who is signed in: name, email and whether they are an administrator. */
export async function GET() {
  return handle(async () => {
    const session = await currentSession()
    if (!session) return Response.json({ error: 'Sign in to continue' }, { status: 401 })
    return Response.json({ id: session.sub, name: session.name, email: session.email, role: session.role, admin: session.role === 'admin' })
  })
}
