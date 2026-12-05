import { z } from 'zod'
import { getContainer } from '@/infrastructure/container'
import { handle } from '@/presentation/http/handle'

const body = z.object({ path: z.string() })

/**
 * Step 2 of a GLB import: `{ path }` from POST /api/models/uploads, once the browser has uploaded
 * the file there. Normalises the model and returns `{ modelUrl, nativeSize }`.
 */
export async function POST(request: Request) {
  return handle(async () => {
    const { path } = body.parse(await request.json())
    return Response.json(await getContainer().importModel.execute({ path }), { status: 201 })
  })
}
