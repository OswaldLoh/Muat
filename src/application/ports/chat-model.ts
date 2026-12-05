import type { ChatMessage } from '@/domain/imagine/chat'

/** A conversational LLM that streams its reply as text chunks. */
export interface ChatModel {
  /**
   * Streams the assistant's next reply. Messages start with a user turn and alternate.
   * Aborting `signal` stops the upstream request.
   */
  stream(input: { system: string; messages: ChatMessage[]; signal?: AbortSignal }): AsyncIterable<string>
}
