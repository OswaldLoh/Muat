import { getContainer } from '@/infrastructure/container'
import { handle } from '@/presentation/http/handle'

/** Read-only view of a shared room, e.g. for a seller opening a buyer's link. */
export async function GET(_request: Request, ctx: RouteContext<'/api/shared/[token]'>) {
  return handle(async () => {
    const { token } = await ctx.params
    const project = await getContainer().getSharedProject.execute({ shareToken: token })
    return Response.json({ name: project.name, plan: project.plan, updatedAt: project.updatedAt })
  })
}
