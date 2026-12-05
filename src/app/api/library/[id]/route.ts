import { getContainer } from '@/infrastructure/container'
import { handle } from '@/presentation/http/handle'
import { libraryItemSchema } from '@/presentation/http/schemas'

export async function PUT(request: Request, ctx: RouteContext<'/api/library/[id]'>) {
  return handle(async () => {
    const { id } = await ctx.params
    const input = libraryItemSchema.parse(await request.json())
    return Response.json(await getContainer().saveLibraryItem.execute({ id, ...input }))
  })
}

export async function DELETE(_request: Request, ctx: RouteContext<'/api/library/[id]'>) {
  return handle(async () => {
    const { id } = await ctx.params
    await getContainer().deleteLibraryItem.execute({ id })
    return new Response(null, { status: 204 })
  })
}
