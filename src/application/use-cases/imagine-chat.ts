import { MAX_HISTORY_MESSAGES, MAX_MESSAGE_CHARS, type ChatMessage } from '@/domain/imagine/chat'
import { ValidationError } from '@/domain/shared/errors'
import { QuotaExceededError } from '../errors'
import type { ChatModel } from '../ports/chat-model'
import type { Clock } from '../ports/system'

export const IMAGINE_SYSTEM_PROMPT = `You are MuatImagine, the furniture design assistant inside Muat, a Malaysian room-planning app. Shoppers chat with you (in English, Malay or a mix) to imagine a furniture item they want to see in 3D in their room.

Help them shape a clear design: the type of item, its style, materials, colours, finish, and its overall size (width × depth × height in cm). Ask one or two short questions at a time about what is still unclear, and suggest concrete options when they are unsure. When the design is clear, sum it up in a short list.

Keep replies short and friendly, in plain text without markdown headings. Stay on furniture and home items; politely steer other topics back. You cannot create the 3D model yourself yet, so do not claim to have made or shown one.`

const DAY_MS = 24 * 60 * 60 * 1000

/**
 * One turn of the MuatImagine chat: validates the conversation, applies the daily cap, and streams
 * the model's reply. Validation and quota errors throw before any text streams.
 */
export class ChatWithImagine {
  private readonly turns: number[] = []

  constructor(
    private readonly model: ChatModel,
    private readonly clock: Clock,
    private readonly dailyLimit: number,
  ) {}

  start(input: { messages: ChatMessage[]; signal?: AbortSignal }): AsyncIterable<string> {
    const messages = input.messages.map(m => ({ role: m.role, content: m.content.trim() }))
    if (messages.length === 0) throw new ValidationError('Send a message to start the conversation')
    if (messages.at(-1)!.role !== 'user') throw new ValidationError('The last message must be from you')
    if (messages.some(m => m.content.length === 0)) throw new ValidationError('Messages cannot be empty')
    if (messages.some(m => m.content.length > MAX_MESSAGE_CHARS)) {
      throw new ValidationError(`Keep each message under ${MAX_MESSAGE_CHARS} characters`)
    }

    // Counted in memory: a prototype cap that resets when the server restarts.
    const now = this.clock.now().getTime()
    while (this.turns.length > 0 && this.turns[0] <= now - DAY_MS) this.turns.shift()
    if (this.turns.length >= this.dailyLimit) {
      throw new QuotaExceededError(`MuatImagine has reached its daily limit of ${this.dailyLimit} messages. Try again tomorrow.`)
    }
    this.turns.push(now)

    return this.model.stream({ system: IMAGINE_SYSTEM_PROMPT, messages: trimHistory(messages), signal: input.signal })
  }
}

/** Keeps the latest messages, starting on a user turn as the model requires. */
function trimHistory(messages: ChatMessage[]): ChatMessage[] {
  let recent = messages.slice(-MAX_HISTORY_MESSAGES)
  const firstUser = recent.findIndex(m => m.role === 'user')
  recent = recent.slice(firstUser)
  return recent
}
