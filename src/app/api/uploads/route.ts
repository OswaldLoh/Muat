import { ValidationError } from '@/domain/shared/errors'
import { getContainer } from '@/infrastructure/container'
import { handle } from '@/presentation/http/handle'

/** Multipart upload with a single `file` field (photo or marketplace screenshot). */
export async function POST(request: Request) {
  return handle(async () => {
    const file = (await request.formData()).get('file')
    if (!(file instanceof File)) throw new ValidationError('Expected a `file` field with an image')
    const result = await getContainer().uploadImage.execute({
      bytes: new Uint8Array(await file.arrayBuffer()),
      contentType: file.type,
    })
    return Response.json(result, { status: 201 })
  })
}
