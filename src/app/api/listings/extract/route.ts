import { getContainer } from '@/infrastructure/container'
import { handle } from '@/presentation/http/handle'
import { extractListingSchema } from '@/presentation/http/schemas'

export async function POST(request: Request) {
  return handle(async () => {
    const input = extractListingSchema.parse(await request.json())
    return Response.json(await getContainer().extractListingDetails.execute(input))
  })
}
