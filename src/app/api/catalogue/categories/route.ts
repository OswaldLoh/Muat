import { getContainer } from '@/infrastructure/container'
import { handle } from '@/presentation/http/handle'

/** Every category with its item count: the admin report, and the category picker for presets. */
export async function GET() {
  return handle(async () => Response.json(await getContainer().listCategories.execute()))
}
