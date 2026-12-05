import { ServiceUnavailableError } from '@/application/errors'
import { getContainer } from '@/infrastructure/container'
import { handle } from '@/presentation/http/handle'
import { loginSchema } from '@/presentation/http/schemas'

/**
 * Desktop app only: signs in to the user's account on the web version (MUAT_WEB_URL) and returns its token.
 * Settings then stores the token encrypted through the Electron bridge. The password is not kept.
 */
export async function POST(request: Request) {
  return handle(async () => {
    const { webSignIn } = getContainer()
    if (!webSignIn) throw new ServiceUnavailableError('This version of Muat is not connected to a web version')
    const { token, email } = await webSignIn.execute(loginSchema.parse(await request.json()))
    return Response.json({ token, email })
  })
}
