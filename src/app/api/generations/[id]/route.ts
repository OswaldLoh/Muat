import { getContainer } from '@/infrastructure/container'
import { handle } from '@/presentation/http/handle'

/** Poll this every few seconds until `status` is `ready` or `failed`. */
export async function GET(_request: Request, ctx: RouteContext<'/api/generations/[id]'>) {
  return handle(async () => {
    const { id } = await ctx.params
    return Response.json(await getContainer().syncGenerationJob.execute({ jobId: id }))
  })
}
