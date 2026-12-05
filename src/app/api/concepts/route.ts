import { z } from 'zod'
import { getContainer } from '@/infrastructure/container'
import { handle } from '@/presentation/http/handle'

/** Two Nano Banana Pro images in parallel plus a short text call: allow well over the usual 30–60 s. */
export const maxDuration = 120

const body = z.object({ prompt: z.string() })

/** `{ prompt }` → `{ id, name, dims, imageUrls }`: two product shots of the described item to choose from. */
export async function POST(request: Request) {
  return handle(async () => {
    const { prompt } = body.parse(await request.json())
    return Response.json(await getContainer().generateConcepts.execute({ prompt }), { status: 201 })
  })
}
