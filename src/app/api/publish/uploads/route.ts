import { z } from 'zod'
import { getContainer } from '@/infrastructure/container'
import { requireSession } from '@/infrastructure/auth/current-session'
import { handle } from '@/presentation/http/handle'

const body = z.object({ files: z.array(z.object({ contentType: z.string(), size: z.number() })).max(60) })

/** Step 1 of publishing a desktop room: one signed upload target per file. Needs a signed-in account (cookie or bearer token). */
export async function POST(request: Request) {
  return handle(async () => {
    await requireSession()
    const input = body.parse(await request.json())
    return Response.json({ targets: await getContainer().publishRoom.prepare(input) }, { status: 201 })
  })
}
