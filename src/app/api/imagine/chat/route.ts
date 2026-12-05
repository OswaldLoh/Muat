import { z } from 'zod'
import { getContainer } from '@/infrastructure/container'
import { handle } from '@/presentation/http/handle'

export const maxDuration = 60

const body = z.object({
  messages: z.array(z.object({ role: z.enum(['user', 'assistant']), content: z.string() })).max(200),
})

/**
 * `{ messages }` → a server-sent event stream of the assistant's reply:
 * `data: {"delta":"..."}` chunks, then `data: {"done":true}`, or `data: {"error":"..."}` if it fails midway.
 * Validation, quota and configuration errors answer with a plain JSON error status instead.
 */
export async function POST(request: Request) {
  return handle(async () => {
    const { messages } = body.parse(await request.json())
    const chunks = getContainer().imagineChat.start({ messages, signal: request.signal })[Symbol.asyncIterator]()

    // Wait for the first chunk so a missing key or rejected request still gets a proper status code.
    const first = await chunks.next()

    const encoder = new TextEncoder()
    const send = (controller: ReadableStreamDefaultController<Uint8Array>, data: unknown) =>
      controller.enqueue(encoder.encode(`data: ${JSON.stringify(data)}\n\n`))

    const stream = new ReadableStream<Uint8Array>({
      async start(controller) {
        try {
          if (!first.done) {
            send(controller, { delta: first.value })
            for (let next = await chunks.next(); !next.done; next = await chunks.next()) send(controller, { delta: next.value })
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
