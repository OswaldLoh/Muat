import { getContainer } from '@/infrastructure/container'
import { currentSession } from '@/infrastructure/auth/current-session'
import { handle } from '@/presentation/http/handle'
import { UnauthorizedError } from '@/application/errors'

/** Who is signed in: name, email and whether they administer the catalogue. */
export async function GET() {
  return handle(async () => {
    const session = await currentSession()
    const user = session ? await getContainer().getUser.execute({ id: session.userId }) : null
    if (!session || !user) throw new UnauthorizedError('Sign in to continue')
    return Response.json({ name: user.name, email: user.email, admin: session.admin })
  })
}
