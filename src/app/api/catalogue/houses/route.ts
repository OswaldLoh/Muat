import { getContainer } from '@/infrastructure/container'
import { handle } from '@/presentation/http/handle'

/** Preset houses in the Catalogue. */
export async function GET() {
  return handle(async () => Response.json(await getContainer().listPresetProjects.execute({ kind: 'house' })))
}
