import { getContainer } from '@/infrastructure/container'
import { handle } from '@/presentation/http/handle'

export async function POST(_request: Request, ctx: RouteContext<'/api/projects/[id]/share'>) {
  return handle(async () => {
    const { id } = await ctx.params
    return Response.json(await getContainer().shareProject.execute({ id }))
  })
}
