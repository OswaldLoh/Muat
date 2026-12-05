import { getContainer } from '@/infrastructure/container'
import { forbiddenUnlessAdmin } from '@/infrastructure/auth/current-session'
import { handle } from '@/presentation/http/handle'
import { presetSchema } from '@/presentation/http/schemas'

/** Administrators: add a preset to the catalogue. Files are uploaded first via /api/uploads and /api/models. */
export async function POST(request: Request) {
  return handle(async () => {
    const denied = await forbiddenUnlessAdmin()
    if (denied) return denied
    const input = presetSchema.parse(await request.json())
    return Response.json(await getContainer().addPreset.execute(input), { status: 201 })
  })
}
