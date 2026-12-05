import { getContainer } from '@/infrastructure/container'
import { handle } from '@/presentation/http/handle'

/** The furniture library ("My furniture"): items from every room, ready to reuse. Signed-in only (proxy.ts). */
export async function GET() {
  return handle(async () => Response.json(await getContainer().listFurnitureLibrary.execute()))
}
