import { getContainer } from '@/infrastructure/container'
import { requireActor } from '@/infrastructure/auth/current-user'
import { handle } from '@/presentation/http/handle'
import { requestGenerationSchema } from '@/presentation/http/schemas'

export async function POST(request: Request) {
  return handle(async () => {
    const input = requestGenerationSchema.parse(await request.json())
    const job = await getContainer().requestFurnitureGeneration.execute({ actor: await requireActor(), ...input })
    return Response.json(job, { status: 202 })
  })
}
