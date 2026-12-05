import { getContainer } from '@/infrastructure/container'
import { handle } from '@/presentation/http/handle'

/** Read-only view of a shared room, e.g. for a seller opening a buyer's link. The desktop app also finds rooms shared from the web version. */
export async function GET(_request: Request, ctx: RouteContext<'/api/shared/[token]'>) {
  return handle(async () => {
    const { token } = await ctx.params
    const room = await getContainer().getSharedRoom.execute({ shareToken: token })
    // Viewers and QR scans hit this often. Browsers keep it for a minute and shared caches for five, serving a stale
    // copy while they refresh, so the database is read once per window rather than once per view.
    return Response.json(room, { headers: { 'Cache-Control': 'public, max-age=60, s-maxage=300, stale-while-revalidate=3600' } })
  })
}
