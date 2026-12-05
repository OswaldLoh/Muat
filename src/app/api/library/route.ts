import { getContainer } from '@/infrastructure/container'
import { handle } from '@/presentation/http/handle'

export async function GET() {
  return handle(async () => Response.json(await getContainer().listLibrary.execute()))
}
