import { requireSession } from '@/infrastructure/auth/current-session'
import { getContainer } from '@/infrastructure/container'
import { handle } from '@/presentation/http/handle'
import { requestGenerationSchema } from '@/presentation/http/schemas'

export async function POST(request: Request) {
  return handle(async () => {
    const { userId } = await requireSession()
    const input = requestGenerationSchema.parse(await request.json())
    const job = await getContainer().requestFurnitureGeneration.execute({ ...input, ownerId: userId })
    return Response.json(job, { status: 202 })
  })
}
