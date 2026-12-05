import { getContainer } from '@/infrastructure/container'
import { requireActor } from '@/infrastructure/auth/current-user'
import { handle } from '@/presentation/http/handle'
import { libraryItemSchema } from '@/presentation/http/schemas'

/** The furniture library ("My furniture"): items from every room, ready to reuse. Signed-in only (proxy.ts). */
export async function GET() {
  return handle(async () => Response.json(await getContainer().listFurnitureLibrary.execute({ actor: await requireActor() })))
}

/** Add furniture's Save: a new item in "My furniture", not yet placed in any room. */
export async function POST(request: Request) {
  return handle(async () => {
    const input = libraryItemSchema.parse(await request.json())
    return Response.json(await getContainer().addLibraryItem.execute({ actor: await requireActor(), ...input }), { status: 201 })
  })
}
