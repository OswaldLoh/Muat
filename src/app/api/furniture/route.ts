import { requireSession } from '@/infrastructure/auth/current-session'
import { getContainer } from '@/infrastructure/container'
import { handle } from '@/presentation/http/handle'

/** The furniture library ("My furniture"): items from the signed-in user's rooms, ready to reuse. */
export async function GET() {
  return handle(async () => Response.json(await getContainer().listFurnitureLibrary.execute({ ownerId: (await requireSession()).userId })))
}
