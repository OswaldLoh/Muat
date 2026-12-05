import type { ChatMessage } from '@/domain/imagine/chat'

/** A function the model may call instead of (or after) replying in text. `parameters` is a JSON Schema object. */
export type ChatTool = { name: string; description: string; parameters: Record<string, unknown> }

/** A piece of the model's reply: streamed text, or a request to run one of the offered tools. */
export type ChatEvent = { type: 'text'; text: string } | { type: 'call'; name: string; args: Record<string, unknown> }

/** A conversational LLM that streams its reply and may call tools. */
export interface ChatModel {
  /**
   * Streams the assistant's next reply. Messages start with a user turn and alternate.
   * Aborting `signal` stops the upstream request.
   */
  stream(input: { system: string; messages: ChatMessage[]; tools?: ChatTool[]; signal?: AbortSignal }): AsyncIterable<ChatEvent>
}
