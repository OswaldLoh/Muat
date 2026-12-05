import { ServiceUnavailableError } from '@/application/errors'
import { requireSession } from '@/infrastructure/auth/current-session'
import { getContainer, serviceStatus } from '@/infrastructure/container'
import { handle } from '@/presentation/http/handle'

export async function POST(_request: Request, ctx: RouteContext<'/api/projects/[id]/share'>) {
  return handle(async () => {
    const { id } = await ctx.params
    const { userId: ownerId } = await requireSession()
    const { shareProject, shareToWeb } = getContainer()
    // Desktop app: publish a copy to the web version so the link works for other people.
    if (shareToWeb) {
      if (serviceStatus().webShare === 'needs-signin') throw new ServiceUnavailableError('Sign in to your Muat web account in Settings to share rooms from the desktop app')
      return Response.json(await shareToWeb.execute({ id, ownerId }))
    }
    return Response.json(await shareProject.execute({ id, ownerId }))
  })
}
