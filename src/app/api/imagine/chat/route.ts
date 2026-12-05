import { z } from 'zod'
import { getContainer } from '@/infrastructure/container'
import { requireActor } from '@/infrastructure/auth/current-user'
import { handle } from '@/presentation/http/handle'
import type { ImagineEvent } from '@/application/use-cases/imagine-chat'

/** A reply may draw images (Pollinations, up to ~60 s) on top of the text. */
export const maxDuration = 120

const dims = z.object({ w: z.number(), d: z.number(), h: z.number() })

const body = z.object({
  messages: z.array(z.object({ role: z.enum(['user', 'assistant']), content: z.string() })).max(200),
  // The images the shopper is choosing from, so "the second one" can go to Hi3D.
  offer: z.object({ name: z.string().max(120), dims, imageUrls: z.array(z.url()).min(1).max(4) }).nullish(),
})

/**
 * `{ messages, offer? }` → a server-sent event stream of the assistant's reply: `data: {"delta":"..."}`
 * text chunks and `data: {"workflow":{...}}` text-to-3D steps the assistant started, then
 * `data: {"done":true}`, or `data: {"error":"..."}` if it fails midway.
 * Validation, quota and configuration errors answer with a plain JSON error status instead.
 */
export async function POST(request: Request) {
  return handle(async () => {
    const { messages, offer } = body.parse(await request.json())
    const chunks = getContainer().imagineChat.start({ actor: await requireActor(), messages, offer, signal: request.signal })[Symbol.asyncIterator]()

    // Wait for the first chunk so a missing key or rejected request still gets a proper status code.
    const first = await chunks.next()

    const encoder = new TextEncoder()
    const send = (controller: ReadableStreamDefaultController<Uint8Array>, data: unknown) =>
      controller.enqueue(encoder.encode(`data: ${JSON.stringify(data)}\n\n`))

    const stream = new ReadableStream<Uint8Array>({
      async start(controller) {
        try {
          const forward = (event: ImagineEvent) => send(controller, event.type === 'text' ? { delta: event.text } : { workflow: event.workflow })
          if (!first.done) {
            forward(first.value)
            for (let next = await chunks.next(); !next.done; next = await chunks.next()) forward(next.value)
          }
          send(controller, { done: true })
        } catch (error) {
          if (!request.signal.aborted) {
            console.error(error)
            send(controller, { error: error instanceof Error && error.name === 'ServiceUnavailableError' ? error.message : 'MuatImagine stopped unexpectedly. Try again.' })
          }
        } finally {
          try { controller.close() } catch { /* the client already went away */ }
        }
      },
      async cancel() {
        await chunks.return?.()
      },
    })

    return new Response(stream, {
      headers: { 'Content-Type': 'text/event-stream; charset=utf-8', 'Cache-Control': 'no-cache, no-transform', Connection: 'keep-alive' },
    })
  })
}
