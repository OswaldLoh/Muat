import { getContainer } from '@/infrastructure/container'
import { requireActor } from '@/infrastructure/auth/current-user'
import { handle } from '@/presentation/http/handle'
import { libraryItemSchema } from '@/presentation/http/schemas'

/** One item of "My furniture" (signed-in only, proxy.ts). */
export async function GET(_request: Request, ctx: RouteContext<'/api/furniture/[id]'>) {
  return handle(async () => {
    const { id } = await ctx.params
    return Response.json(await getContainer().getLibraryItem.execute({ actor: await requireActor(), id }))
  })
}

/** Saves edits from the item's focused editor (/app/furniture/[id]). */
export async function PATCH(request: Request, ctx: RouteContext<'/api/furniture/[id]'>) {
  return handle(async () => {
    const { id } = await ctx.params
    const input = libraryItemSchema.parse(await request.json())
    return Response.json(await getContainer().updateLibraryItem.execute({ actor: await requireActor(), id, ...input }))
  })
}
