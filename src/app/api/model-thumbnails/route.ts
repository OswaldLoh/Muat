import { z } from 'zod'
import { getContainer } from '@/infrastructure/container'
import { handle } from '@/presentation/http/handle'

// Pages loaded before snapshots became one per model also send w, d and h; they are ignored.
const fields = z.object({ modelUrl: z.string().min(1) })

/**
 * Multipart `{ image (PNG), modelUrl }`: a snapshot the browser rendered of a model.
 * Returns `{ key, url }`; when the model already had a snapshot, that one is kept and returned.
 */
export async function POST(request: Request) {
  return handle(async () => {
    const form = await request.formData()
    const image = form.get('image')
    const { modelUrl } = fields.parse(Object.fromEntries([...form.entries()].filter(([, v]) => typeof v === 'string')))
    const png = image instanceof Blob ? new Uint8Array(await image.arrayBuffer()) : new Uint8Array()
    return Response.json(await getContainer().saveModelThumbnail.execute({ modelUrl, png }), { status: 201 })
  })
}
