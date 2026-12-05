import { z } from 'zod'
import { getContainer } from '@/infrastructure/container'
import { handle } from '@/presentation/http/handle'

const body = z.object({ size: z.number() })

/**
 * Step 1 of a GLB import: returns a one-time target the browser uploads the raw file to directly.
 * Then POST /api/models with the returned `path`.
 */
export async function POST(request: Request) {
  return handle(async () => {
    const { size } = body.parse(await request.json())
    return Response.json(await getContainer().importModel.prepare({ size }), { status: 201 })
  })
}
