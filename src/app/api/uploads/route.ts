import { z } from 'zod'
import { getContainer } from '@/infrastructure/container'
import { handle } from '@/presentation/http/handle'

const body = z.object({ contentType: z.string(), size: z.number() })

/**
 * `{ contentType, size }` of a photo or marketplace screenshot. Returns `{ upload, url }`: the
 * browser PUTs the image to `upload` itself, and it is then served at `url`.
 */
export async function POST(request: Request) {
  return handle(async () => {
    const input = body.parse(await request.json())
    return Response.json(await getContainer().uploadImage.execute(input), { status: 201 })
  })
}
