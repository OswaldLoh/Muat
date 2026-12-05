import { getContainer } from '@/infrastructure/container'
import { forbiddenUnlessAdmin } from '@/infrastructure/auth/admin-session'
import { handle } from '@/presentation/http/handle'

/** Administrators: remove a preset from the catalogue. Rooms already using it keep it. */
export async function DELETE(_request: Request, ctx: RouteContext<'/api/admin/catalogue/[id]'>) {
  return handle(async () => {
    const denied = await forbiddenUnlessAdmin()
    if (denied) return denied
    const { id } = await ctx.params
    await getContainer().retirePreset.execute({ id })
    return new Response(null, { status: 204 })
  })
}
