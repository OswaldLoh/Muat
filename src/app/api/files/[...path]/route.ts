import { NotFoundError } from '@/domain/shared/errors'
import { getContainer, serviceStatus } from '@/infrastructure/container'
import { LocalFileStorage } from '@/infrastructure/local/local-store'
import { handle } from '@/presentation/http/handle'

function localStorage(): LocalFileStorage {
  const storage = getContainer().storage
  if (serviceStatus().storage !== 'local' || !(storage instanceof LocalFileStorage)) {
    throw new NotFoundError('File not found')
  }
  return storage
}

/** Serves uploads and models in local-storage mode. With Supabase, files are served by Supabase. */
export async function GET(_request: Request, ctx: RouteContext<'/api/files/[...path]'>) {
  return handle(async () => {
    const storage = localStorage()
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

/**
 * Local-storage stand-in for a Supabase signed upload URL: takes the raw file at a path that
 * createUploadTarget handed out. Like a signed Supabase URL, the prepared path is the permission: createUploadTarget is only reachable with the session cookie or the publish key.
 */
export async function PUT(request: Request, ctx: RouteContext<'/api/files/[...path]'>) {
  return handle(async () => {
    const storage = localStorage()
    const [bucket, ...rest] = (await ctx.params).path
    const bytes = new Uint8Array(await request.arrayBuffer())
    await storage.receiveUpload(bucket, rest.join('/'), request.headers.get('content-type') ?? '', bytes)
    return new Response(null, { status: 204 })
  })
}
