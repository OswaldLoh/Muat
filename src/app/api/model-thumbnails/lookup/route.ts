import { z } from 'zod'
import { getContainer } from '@/infrastructure/container'
import { handle } from '@/presentation/http/handle'

const body = z.object({ keys: z.array(z.string()).max(300) })

/** `{ keys }` (see thumbnailKey). Returns `{ thumbnails: { [key]: imageUrl } }` for those that exist. */
export async function POST(request: Request) {
  return handle(async () => {
    const { keys } = body.parse(await request.json())
    return Response.json({ thumbnails: await getContainer().getModelThumbnails.execute({ keys }) })
  })
}
