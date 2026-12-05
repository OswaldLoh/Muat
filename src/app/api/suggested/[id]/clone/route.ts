import { requireSession } from '@/infrastructure/auth/current-session'
import { getContainer } from '@/infrastructure/container'
import { handle } from '@/presentation/http/handle'

/** Opens a Suggested preset as a fresh user project. The clone has its own id. */
export async function POST(_request: Request, ctx: RouteContext<'/api/suggested/[id]/clone'>) {
  return handle(async () => {
    const { id } = await ctx.params
    const clone = await getContainer().clonePresetProject.execute({ presetId: id, ownerId: (await requireSession()).userId })
    return Response.json(clone, { status: 201 })
  })
}
