import { ValidationError } from '@/domain/shared/errors'
import { getContainer } from '@/infrastructure/container'
import { handle } from '@/presentation/http/handle'

/** Multipart upload with a single `file` field holding a .glb (e.g. exported from Hi3D Agent). */
export async function POST(request: Request) {
  return handle(async () => {
    const file = (await request.formData()).get('file')
    if (!(file instanceof File)) throw new ValidationError('Expected a `file` field with a .glb model')
    const result = await getContainer().importModel.execute({ bytes: new Uint8Array(await file.arrayBuffer()) })
    return Response.json(result, { status: 201 })
  })
}
