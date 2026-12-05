import { getContainer } from '@/infrastructure/container'
import { forbiddenUnlessAdmin } from '@/infrastructure/auth/current-session'
import { handle } from '@/presentation/http/handle'
import { categorySchema } from '@/presentation/http/schemas'

/** Administrators: rename a category; its catalogue items move with it. */
export async function PATCH(request: Request, ctx: RouteContext<'/api/admin/categories/[id]'>) {
  return handle(async () => {
    const denied = await forbiddenUnlessAdmin()
    if (denied) return denied
    const { id } = await ctx.params
    const input = categorySchema.parse(await request.json())
    return Response.json(await getContainer().renameCategory.execute({ id, ...input }))
  })
}
