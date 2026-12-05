import { getContainer } from '@/infrastructure/container'
import { requireActor } from '@/infrastructure/auth/current-user'
import { handle } from '@/presentation/http/handle'

/** The poll that finds Hi3D done downloads, processes and stores the model (about 30 MB). */
export const maxDuration = 120

/** Poll this every few seconds until `status` is `ready` or `failed`. */
export async function GET(_request: Request, ctx: RouteContext<'/api/generations/[id]'>) {
  return handle(async () => {
    const { id } = await ctx.params
    return Response.json(await getContainer().syncGenerationJob.execute({ actor: await requireActor(), jobId: id }))
  })
}
