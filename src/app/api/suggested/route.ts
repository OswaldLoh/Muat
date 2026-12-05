import { getContainer } from '@/infrastructure/container'
import { handle } from '@/presentation/http/handle'

/** Preset rooms and houses for the dashboard's Suggested section. */
export async function GET() {
  return handle(async () => Response.json(await getContainer().listAllPresetProjects.execute()))
}
