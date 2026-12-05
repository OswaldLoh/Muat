import { getContainer } from '@/infrastructure/container'
import { forbiddenUnlessAdmin } from '@/infrastructure/auth/current-session'
import { handle } from '@/presentation/http/handle'
import { presetSchema } from '@/presentation/http/schemas'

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

/** Administrators: edit a preset's details, photo or model. */
export async function PATCH(request: Request, ctx: RouteContext<'/api/admin/catalogue/[id]'>) {
  return handle(async () => {
    const denied = await forbiddenUnlessAdmin()
    if (denied) return denied
    const { id } = await ctx.params
    const input = presetSchema.parse(await request.json())
    return Response.json(await getContainer().updatePreset.execute({ id, ...input }))
  })
}
