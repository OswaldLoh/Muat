import { z } from 'zod'
import { getContainer } from '@/infrastructure/container'
import { handle } from '@/presentation/http/handle'

const fields = z.object({
  modelUrl: z.string().min(1),
  w: z.coerce.number().positive(),
  d: z.coerce.number().positive(),
  h: z.coerce.number().positive(),
})

/**
 * Multipart `{ image (PNG), modelUrl, w, d, h }`: a snapshot the browser rendered of a model.
 * Returns `{ key, url }`; when the model already had a snapshot, that one is kept and returned.
 */
export async function POST(request: Request) {
  return handle(async () => {
    const form = await request.formData()
    const image = form.get('image')
    const { modelUrl, w, d, h } = fields.parse(Object.fromEntries([...form.entries()].filter(([, v]) => typeof v === 'string')))
    const png = image instanceof Blob ? new Uint8Array(await image.arrayBuffer()) : new Uint8Array()
    return Response.json(await getContainer().saveModelThumbnail.execute({ modelUrl, dims: { w, d, h }, png }), { status: 201 })
  })
}
