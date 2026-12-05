import { z } from 'zod'
import { ValidationError } from '@/domain/shared/errors'
import { getContainer } from '@/infrastructure/container'
import { requirePublishKey } from '@/infrastructure/web/publish-key'
import { handle } from '@/presentation/http/handle'
import { planSchema } from '@/presentation/http/schemas'

const body = z.object({ name: z.string(), kind: z.enum(['room', 'house']), plan: planSchema, token: z.string().regex(/^[A-Za-z0-9-]{8,80}$/).optional() })
const MAX_BODY_BYTES = 1024 * 1024

/** Step 2: the plan, once its files are uploaded. Creates a read-only shared room and returns its token. */
export async function POST(request: Request) {
  return handle(async () => {
    requirePublishKey(request)
    const text = await request.text()
    if (text.length > MAX_BODY_BYTES) throw new ValidationError('The room is too large to share')
    const input = body.parse(JSON.parse(text))
    return Response.json(await getContainer().publishRoom.finish(input), { status: 201 })
  })
}
