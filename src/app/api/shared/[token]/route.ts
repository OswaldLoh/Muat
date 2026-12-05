import { getContainer } from '@/infrastructure/container'
import { handle } from '@/presentation/http/handle'

/** Read-only view of a shared room, e.g. for a seller opening a buyer's link. The desktop app also finds rooms shared from the web version. */
export async function GET(_request: Request, ctx: RouteContext<'/api/shared/[token]'>) {
  return handle(async () => {
    const { token } = await ctx.params
    return Response.json(await getContainer().getSharedRoom.execute({ shareToken: token }))
  })
}
