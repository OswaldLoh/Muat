import type { ChatMessage, ImagineOffer, ImagineWorkflow } from '@/domain/imagine/chat'
import { ApiError } from '../editor/api'

type StreamEvent = { delta?: string; workflow?: ImagineWorkflow; done?: boolean; error?: string }

/**
 * Sends the conversation (and the images on offer, if any) and calls `onDelta` with each piece of the
 * assistant's reply as it streams, and `onWorkflow` with each text-to-3D step it starts. Resolves when
 * the reply is complete; rejects with ApiError on failure. An abort resolves quietly.
 */
export async function streamImagineReply(
  messages: ChatMessage[],
  offer: ImagineOffer | null,
  opts: { onDelta: (text: string) => void; onWorkflow: (workflow: ImagineWorkflow) => void; signal?: AbortSignal },
): Promise<void> {
  let response: Response
  try {
    response = await fetch('/api/imagine/chat', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ messages, offer }),
      signal: opts.signal,
    })
  } catch {
    if (opts.signal?.aborted) return
    throw new ApiError('Could not reach the server. Check your connection.', 0)
  }
  if (!response.ok || !response.body) {
    const body = (await response.json().catch(() => null)) as { error?: string } | null
    throw new ApiError(body?.error ?? `Request failed (HTTP ${response.status})`, response.status)
  }

  const reader = response.body.pipeThrough(new TextDecoderStream()).getReader()
  let buffer = ''
  try {
    for (;;) {
      const { value, done } = await reader.read()
      if (done) break
      buffer += value
      // Server-sent events are separated by a blank line.
      let end: number
      while ((end = buffer.indexOf('\n\n')) !== -1) {
        const line = buffer.slice(0, end).trim()
        buffer = buffer.slice(end + 2)
        if (!line.startsWith('data:')) continue
        const event = JSON.parse(line.slice(5)) as StreamEvent
        if (event.error) throw new ApiError(event.error, 502)
        if (event.delta) opts.onDelta(event.delta)
        if (event.workflow) opts.onWorkflow(event.workflow)
        if (event.done) return
      }
    }
  } catch (error) {
    if (opts.signal?.aborted) return
    if (error instanceof ApiError) throw error
    throw new ApiError('The connection dropped before the reply finished. Try again.', 0)
  }
  if (!opts.signal?.aborted) throw new ApiError('The reply ended unexpectedly. Try again.', 0)
}
