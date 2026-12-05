import { getContainer } from '@/infrastructure/container'
import { handle } from '@/presentation/http/handle'

/** Preset catalogue for every signed-in user ("Catalogue" in Add furniture). */
export async function GET() {
  return handle(async () => Response.json(await getContainer().listPresets.execute()))
}
