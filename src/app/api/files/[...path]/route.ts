import { NotFoundError } from '@/domain/shared/errors'
import { getContainer, serviceStatus } from '@/infrastructure/container'
import { LocalFileStorage } from '@/infrastructure/local/local-store'
import { handle } from '@/presentation/http/handle'

/** Serves uploads and models in local-storage mode. With Supabase, files are served by Supabase. */
export async function GET(_request: Request, ctx: RouteContext<'/api/files/[...path]'>) {
  return handle(async () => {
    const storage = getContainer().storage
    if (serviceStatus().storage !== 'local' || !(storage instanceof LocalFileStorage)) {
      throw new NotFoundError('File not found')
    }
    const [bucket, ...rest] = (await ctx.params).path
    const file = await storage.readFile(bucket, rest.join('/'))
    return new Response(Buffer.from(file.bytes), {
      headers: {
        'Content-Type': file.contentType,
        'Cache-Control': 'public, max-age=31536000, immutable',
        'X-Content-Type-Options': 'nosniff',
      },
    })
  })
}
