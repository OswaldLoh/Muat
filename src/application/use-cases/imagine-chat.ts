import { MAX_HISTORY_MESSAGES, MAX_MESSAGE_CHARS, type ChatMessage, type ImagineDims, type ImagineOffer, type ImagineWorkflow } from '@/domain/imagine/chat'
import type { Actor } from '@/domain/user/user'
import { ValidationError } from '@/domain/shared/errors'
import { QuotaExceededError, ServiceUnavailableError } from '../errors'
import type { ChatEvent, ChatModel, ChatTool } from '../ports/chat-model'
import type { Clock } from '../ports/system'
import { CONCEPT_PROMPT_MAX, type GenerateConcepts } from './generate-concepts'
import type { RequestFurnitureGeneration } from './generation'

export const IMAGINE_SYSTEM_PROMPT = `You are MuatImagine, the furniture design assistant inside Muat, a Malaysian room-planning app. Shoppers chat with you (in English, Malay or a mix) to imagine a furniture item and get it as a true-size 3D model for their room.

Help them shape a clear design: the type of item, its style, materials, colours, finish, and its overall size (width × depth × height in cm). Ask one or two short questions at a time about what is still unclear, and suggest concrete options when they are unsure. If they don't know a size, propose a typical one and use it once they agree or don't object.

You create the item yourself, with two tools, without the shopper pressing anything:
1. draw_furniture_images: as soon as you know the item type, style, materials and colours, and all three sizes, call this tool in that same reply. Do not sum up the design and ask for confirmation first, and never just say that you will draw it: only the tool call draws anything, and words alone show the shopper nothing. The app shows the shopper the images (usually 2 options).
2. build_3d_model: when the shopper picks or approves one of the images ("the first one", "option 2", "yes, that one", "nombor dua"), call it with that option. If only one image was drawn, an approval means option 1. Hi3D then builds the 3D model in the chat and it is saved to the shopper's furniture automatically.
If the shopper wants changes to the drawn images, update the design and call draw_furniture_images again. If a step failed, explain briefly and offer to try again; call the tool again when they agree.

Lines in square brackets in your earlier messages are notes from the app about what it showed the shopper; they are not visible to the shopper and you must never write them yourself.

Keep replies short and friendly, in plain text without markdown headings. Stay on furniture and home items; politely steer other topics back. Never claim an image or model exists unless the app's notes say so.`

const TOOLS: ChatTool[] = [
  {
    name: 'draw_furniture_images',
    description: 'Draw product images of the agreed furniture design for the shopper to choose from. Call once type, style, materials, colours and all three sizes are known.',
    parameters: {
      type: 'object',
      properties: {
        name: { type: 'string', description: 'Short English product name, e.g. "Matte white minimalist desk". Max 60 characters.' },
        description: {
          type: 'string',
          description: `Complete English description of how the item looks: type, shape, materials, colours, finish, legs or base, details and style. Under ${CONCEPT_PROMPT_MAX - 100} characters.`,
        },
        widthCm: { type: 'number', description: 'Overall width in cm (widest side seen from the front).' },
        depthCm: { type: 'number', description: 'Overall depth in cm (front to back).' },
        heightCm: { type: 'number', description: 'Overall height in cm (floor to top).' },
      },
      required: ['name', 'description', 'widthCm', 'depthCm', 'heightCm'],
    },
  },
  {
    name: 'build_3d_model',
    description: 'Build the 3D model from the image the shopper picked or approved. Only after draw_furniture_images has shown images.',
    parameters: {
      type: 'object',
      properties: { option: { type: 'integer', description: 'The chosen image, counted from 1.' } },
      required: ['option'],
    },
  },
]

const DAY_MS = 24 * 60 * 60 * 1000

export type ImagineEvent = { type: 'text'; text: string } | { type: 'workflow'; workflow: ImagineWorkflow }

/**
 * One turn of the MuatImagine chat: validates the conversation, applies the daily cap, streams the
 * model's reply, and runs the text-to-3D step the model starts on its own (draw images, or have Hi3D
 * build the chosen one). Validation and quota errors throw before anything streams.
 */
export class ChatWithImagine {
  private readonly turns: number[] = []

  constructor(
    private readonly model: ChatModel,
    private readonly concepts: Pick<GenerateConcepts, 'execute'>,
    private readonly generation: Pick<RequestFurnitureGeneration, 'execute'>,
    private readonly clock: Clock,
    private readonly dailyLimit: number,
  ) {}

  start(input: { actor: Actor; messages: ChatMessage[]; offer?: ImagineOffer | null; signal?: AbortSignal }): AsyncIterable<ImagineEvent> {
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

    const events = this.model.stream({ system: IMAGINE_SYSTEM_PROMPT, messages: trimHistory(messages), tools: TOOLS, signal: input.signal })
    return this.run(events, input.offer ?? null, input.actor)
  }

  private async *run(events: AsyncIterable<ChatEvent>, offer: ImagineOffer | null, actor: Actor): AsyncIterable<ImagineEvent> {
    for await (const event of events) {
      if (event.type === 'text') {
        yield event
        continue
      }
      // One workflow step per turn: the model sees its result in the next turn's notes.
      if (event.name === 'draw_furniture_images') yield* this.draw(event.args)
      else if (event.name === 'build_3d_model') yield* this.build(event.args, offer, actor)
      else continue
      return
    }
  }

  private async *draw(args: Record<string, unknown>): AsyncIterable<ImagineEvent> {
    const name = text(args.name, 60) || 'Furniture'
    const dims = sizeOf(args)
    const description = text(args.description, CONCEPT_PROMPT_MAX)
    if (!dims || !description) {
      yield { type: 'workflow', workflow: { kind: 'drawFailed', name, message: 'The design is missing its look or its width, depth and height.' } }
      return
    }
    yield { type: 'workflow', workflow: { kind: 'drawing', name, dims } }
    try {
      const { imageUrls } = await this.concepts.execute({ prompt: description })
      yield { type: 'workflow', workflow: { kind: 'images', name, dims, imageUrls } }
    } catch (error) {
      yield { type: 'workflow', workflow: { kind: 'drawFailed', name, message: shownMessage(error, "The images couldn't be drawn. Try again.") } }
    }
  }

  private async *build(args: Record<string, unknown>, offer: ImagineOffer | null, actor: Actor): AsyncIterable<ImagineEvent> {
    const option = typeof args.option === 'number' ? Math.round(args.option) : NaN
    const imageUrl = offer?.imageUrls[option - 1]
    if (!offer || !imageUrl) {
      yield { type: 'workflow', workflow: { kind: 'buildFailed', name: offer?.name ?? 'Furniture', message: 'There is no drawn image with that number to build from.' } }
      return
    }
    try {
      const job = await this.generation.execute({ actor, projectId: null, imageUrls: [imageUrl] })
      yield { type: 'workflow', workflow: { kind: 'building', name: offer.name, dims: offer.dims, imageUrl, option, jobId: job.id } }
    } catch (error) {
      yield { type: 'workflow', workflow: { kind: 'buildFailed', name: offer.name, message: shownMessage(error, "Hi3D couldn't start. Try again.") } }
    }
  }
}

const text = (v: unknown, max: number) => (typeof v === 'string' ? v.replace(/\s+/g, ' ').trim().slice(0, max) : '')

function sizeOf(args: Record<string, unknown>): ImagineDims | null {
  const [w, d, h] = [args.widthCm, args.depthCm, args.heightCm].map(v => (typeof v === 'number' && v > 0 && v <= 2000 ? Math.round(v * 10) / 10 : NaN))
  return [w, d, h].every(Number.isFinite) ? { w, d, h } : null
}

/** Messages of the app's own errors are written for shoppers; anything else stays generic. */
function shownMessage(error: unknown, fallback: string): string {
  if (error instanceof ValidationError || error instanceof QuotaExceededError || error instanceof ServiceUnavailableError) return error.message
  console.error('[muat] MuatImagine workflow step failed:', error)
  return fallback
}

/** Keeps the latest messages, starting on a user turn as the model requires. */
function trimHistory(messages: ChatMessage[]): ChatMessage[] {
  let recent = messages.slice(-MAX_HISTORY_MESSAGES)
  const firstUser = recent.findIndex(m => m.role === 'user')
  recent = recent.slice(firstUser)
  return recent
}
