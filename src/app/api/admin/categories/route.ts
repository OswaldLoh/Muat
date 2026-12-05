import { getContainer } from '@/infrastructure/container'
import { forbiddenUnlessAdmin } from '@/infrastructure/auth/current-session'
import { handle } from '@/presentation/http/handle'
import { categorySchema } from '@/presentation/http/schemas'

/** Administrators: add a furniture category. */
export async function POST(request: Request) {
  return handle(async () => {
    const denied = await forbiddenUnlessAdmin()
    if (denied) return denied
    const input = categorySchema.parse(await request.json())
    return Response.json(await getContainer().addCategory.execute(input), { status: 201 })
  })
}
