import { getContainer } from '@/infrastructure/container'
import { handle } from '@/presentation/http/handle'
import { saveProjectSchema } from '@/presentation/http/schemas'

export async function GET(_request: Request, ctx: RouteContext<'/api/projects/[id]'>) {
  return handle(async () => {
    const { id } = await ctx.params
    return Response.json(await getContainer().getProject.execute({ id }))
  })
}

export async function PUT(request: Request, ctx: RouteContext<'/api/projects/[id]'>) {
  return handle(async () => {
    const { id } = await ctx.params
    const input = saveProjectSchema.parse(await request.json())
    return Response.json(await getContainer().saveProject.execute({ id, ...input }))
  })
}

export async function DELETE(_request: Request, ctx: RouteContext<'/api/projects/[id]'>) {
  return handle(async () => {
    const { id } = await ctx.params
    await getContainer().deleteProject.execute({ id })
    return new Response(null, { status: 204 })
  })
}
