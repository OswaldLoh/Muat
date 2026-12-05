import { requireSession } from '@/infrastructure/auth/current-session'
import { getContainer } from '@/infrastructure/container'
import { handle } from '@/presentation/http/handle'
import { libraryItemSchema } from '@/presentation/http/schemas'

/** The furniture library ("My furniture"): items from the signed-in user's rooms, ready to reuse. */
export async function GET() {
  return handle(async () => Response.json(await getContainer().listFurnitureLibrary.execute({ ownerId: (await requireSession()).userId })))
}

/** Add furniture's Save: a new item in "My furniture", not yet placed in any room. */
export async function POST(request: Request) {
  return handle(async () => {
    const input = libraryItemSchema.parse(await request.json())
    return Response.json(await getContainer().addLibraryItem.execute({ ...input, ownerId: (await requireSession()).userId }), { status: 201 })
  })
}
