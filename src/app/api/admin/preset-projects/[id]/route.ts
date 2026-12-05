import { getContainer } from '@/infrastructure/container'
import { forbiddenUnlessAdmin } from '@/infrastructure/auth/admin-session'
import { handle } from '@/presentation/http/handle'
import { presetProjectSchema } from '@/presentation/http/schemas'

/** Administrators: replace a preset's details, plan or description. */
export async function PATCH(request: Request, ctx: RouteContext<'/api/admin/preset-projects/[id]'>) {
  return handle(async () => {
    const denied = await forbiddenUnlessAdmin()
    if (denied) return denied
    const { id } = await ctx.params
    const input = presetProjectSchema.parse(await request.json())
    return Response.json(await getContainer().savePresetProject.execute({ id, ...input }))
  })
}
