import { getContainer } from '@/infrastructure/container'
import { requireActor } from '@/infrastructure/auth/current-user'
import { handle } from '@/presentation/http/handle'
import { saveProjectSchema } from '@/presentation/http/schemas'

export async function GET(_request: Request, ctx: RouteContext<'/api/projects/[id]'>) {
  return handle(async () => {
    const { id } = await ctx.params
    return Response.json(await getContainer().getProject.execute({ actor: await requireActor(), id }))
  })
}

export async function PUT(request: Request, ctx: RouteContext<'/api/projects/[id]'>) {
  return handle(async () => {
    const { id } = await ctx.params
    const input = saveProjectSchema.parse(await request.json())
    return Response.json(await getContainer().saveProject.execute({ actor: await requireActor(), id, ...input }))
  })
}

export async function DELETE(_request: Request, ctx: RouteContext<'/api/projects/[id]'>) {
  return handle(async () => {
    const { id } = await ctx.params
    await getContainer().deleteProject.execute({ actor: await requireActor(), id })
    return new Response(null, { status: 204 })
  })
}
