import 'server-only'
import Anthropic from '@anthropic-ai/sdk'
import { ServiceUnavailableError } from '@/application/errors'
import type { ChatModel } from '@/application/ports/chat-model'
import type { ChatMessage } from '@/domain/imagine/chat'

const MODEL = 'claude-opus-5-5'

/** Streams MuatImagine replies from Claude. */
export class ClaudeChatModel implements ChatModel {
  private readonly client: Anthropic

  constructor(apiKey: string) {
    this.client = new Anthropic({ apiKey })
  }

  async *stream(input: { system: string; messages: ChatMessage[]; signal?: AbortSignal }): AsyncIterable<string> {
    const stream = this.client.beta.messages.stream(
      {
        model: MODEL,
        max_tokens: 4000,
        // A refused request is re-run on a fallback model chosen by refusal category.
        betas: ['server-side-fallback-2026-07-01'],
        fallbacks: 'default',
        // Chat replies are short and conversational: low effort keeps them quick.
        output_config: { effort: 'low' },
        system: input.system,
        messages: input.messages.map(m => ({ role: m.role, content: m.content })),
      },
      { signal: input.signal },
    )

    try {
      for await (const event of stream) {
        if (event.type === 'content_block_delta' && event.delta.type === 'text_delta') yield event.delta.text
      }
      const final = await stream.finalMessage()
      if (final.stop_reason === 'refusal') yield "\n\nSorry, I can't help with that. Let's get back to your furniture design."
    } catch (error) {
      if (input.signal?.aborted) return
      if (error instanceof Anthropic.AuthenticationError) {
        throw new ServiceUnavailableError('The LLM API key was rejected; check LLM_API_KEY')
      }
      if (error instanceof Anthropic.RateLimitError) {
        throw new ServiceUnavailableError('MuatImagine is busy right now; try again shortly')
      }
      if (error instanceof Anthropic.APIError) {
        throw new ServiceUnavailableError(`MuatImagine couldn't reply (${error.status ?? 'network'}). Try again.`)
      }
      throw error
    } finally {
      stream.abort()
    }
  }
}

export class UnavailableChatModel implements ChatModel {
  async *stream(): AsyncIterable<string> {
    throw new ServiceUnavailableError('MuatImagine is not configured: set LLM_API_KEY')
  }
}
