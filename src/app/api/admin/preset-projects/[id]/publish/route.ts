import { z } from 'zod'
import { getContainer } from '@/infrastructure/container'
import { forbiddenUnlessAdmin } from '@/infrastructure/auth/current-session'
import { handle } from '@/presentation/http/handle'

const bodySchema = z.object({ published: z.boolean() })

/** Administrators: publish a preset to users' Suggested ({ published: true }) or unpublish it to draft. */
export async function PUT(request: Request, ctx: RouteContext<'/api/admin/preset-projects/[id]/publish'>) {
  return handle(async () => {
    const denied = await forbiddenUnlessAdmin()
    if (denied) return denied
    const { id } = await ctx.params
    const { published } = bodySchema.parse(await request.json())
    await getContainer().setPresetPublished.execute({ id, published })
    return new Response(null, { status: 204 })
  })
}
