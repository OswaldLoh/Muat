import { getContainer } from '@/infrastructure/container'
import { forbiddenUnlessAdmin } from '@/infrastructure/auth/current-session'
import { handle } from '@/presentation/http/handle'
import { presetProjectSchema } from '@/presentation/http/schemas'

/** Administrators: add a preset room or house to the Suggested catalogue. */
export async function POST(request: Request) {
  return handle(async () => {
    const denied = await forbiddenUnlessAdmin()
    if (denied) return denied
    const input = presetProjectSchema.parse(await request.json())
    return Response.json(await getContainer().savePresetProject.execute(input), { status: 201 })
  })
}
