import 'server-only'
import type { GoogleGenAI } from '@google/genai'
import type { ChatEvent, ChatModel, ChatTool } from '@/application/ports/chat-model'
import type { ChatMessage } from '@/domain/imagine/chat'
import { toAppError } from './gemini-errors'

/** Flash-Lite, Google's cheapest Gemini tier: enough for the prototype chat. Override with GEMINI_CHAT_MODEL.
 * (The `gemini-flash-lite-latest` alias answers 404 on generateContent.) */
export const DEFAULT_GEMINI_CHAT_MODEL = 'gemini-3.5-flash-lite'

const REPLY_FAILED = "MuatImagine couldn't reply right now. Try again."

/** Streams MuatImagine replies from a Gemini model (Google AI Studio key). */
export class GeminiChatModel implements ChatModel {
  constructor(
    private readonly client: GoogleGenAI,
    private readonly model: string = DEFAULT_GEMINI_CHAT_MODEL,
  ) {}

  async *stream(input: { system: string; messages: ChatMessage[]; tools?: ChatTool[]; signal?: AbortSignal }): AsyncIterable<ChatEvent> {
    try {
      const chunks = await this.client.models.generateContentStream({
        model: this.model,
        contents: input.messages.map(m => ({ role: m.role === 'assistant' ? 'model' : 'user', parts: [{ text: m.content }] })),
        config: {
          systemInstruction: input.system,
          maxOutputTokens: 2000,
          abortSignal: input.signal,
          ...(input.tools?.length
            ? { tools: [{ functionDeclarations: input.tools.map(t => ({ name: t.name, description: t.description, parametersJsonSchema: t.parameters })) }] }
            : {}),
        },
      })
      for await (const chunk of chunks) {
        const text = chunk.text
        if (text) yield { type: 'text', text }
        for (const call of chunk.functionCalls ?? []) {
          if (call.name) yield { type: 'call', name: call.name, args: call.args ?? {} }
        }
      }
    } catch (error) {
      if (input.signal?.aborted) return
      throw toAppError(error, REPLY_FAILED)
    }
  }
}
