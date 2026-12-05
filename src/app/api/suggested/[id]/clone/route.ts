import { getContainer } from '@/infrastructure/container'
import { requireActor } from '@/infrastructure/auth/current-user'
import { handle } from '@/presentation/http/handle'

/** Opens a Suggested preset as a fresh user project. The clone has its own id. */
export async function POST(_request: Request, ctx: RouteContext<'/api/suggested/[id]/clone'>) {
  return handle(async () => {
    const { id } = await ctx.params
    const clone = await getContainer().clonePresetProject.execute({ actor: await requireActor(), presetId: id })
    return Response.json(clone, { status: 201 })
  })
}
