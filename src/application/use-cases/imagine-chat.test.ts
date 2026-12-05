import { describe, expect, it } from 'vitest'
import type { GenerationJob } from '@/domain/generation/generation-job'
import type { ChatMessage, ImagineOffer } from '@/domain/imagine/chat'
import { MAX_HISTORY_MESSAGES } from '@/domain/imagine/chat'
import { ValidationError } from '@/domain/shared/errors'
import { QuotaExceededError } from '../errors'
import type { ChatEvent, ChatModel, ChatTool } from '../ports/chat-model'
import { ChatWithImagine, IMAGINE_SYSTEM_PROMPT, type ImagineEvent } from './imagine-chat'

class FakeModel implements ChatModel {
  calls: { system: string; messages: ChatMessage[]; tools?: ChatTool[] }[] = []
  reply: ChatEvent[] = [
    { type: 'text', text: 'Hello' },
    { type: 'text', text: ' there' },
  ]
  async *stream(input: { system: string; messages: ChatMessage[]; tools?: ChatTool[] }) {
    this.calls.push(input)
    yield* this.reply
  }
}

class FakeConcepts {
  prompts: string[] = []
  failure: Error | null = null
  async execute(input: { prompt: string }) {
    this.prompts.push(input.prompt)
    if (this.failure) throw this.failure
    return { id: 'c1', name: 'n', dims: { w: null, d: null, h: null }, imageUrls: ['https://s/1.jpg', 'https://s/2.jpg'] }
  }
}

class FakeGeneration {
  imageUrls: readonly string[][] = []
  async execute(input: { actor: { id: string }; projectId?: string | null; imageUrls: readonly string[] }) {
    this.imageUrls = [...this.imageUrls, [...input.imageUrls]]
    return { id: 'job1' } as GenerationJob
  }
}

const at = (iso: string) => ({ now: () => new Date(iso) })
const collect = async (events: AsyncIterable<ImagineEvent>) => {
  const all: ImagineEvent[] = []
  for await (const e of events) all.push(e)
  return all
}
const textOf = (events: ImagineEvent[]) => events.flatMap(e => (e.type === 'text' ? [e.text] : [])).join('')
const workflows = (events: ImagineEvent[]) => events.flatMap(e => (e.type === 'workflow' ? [e.workflow] : []))

function setup(limit = 10, clock = at('2026-12-05T08:00:00Z')) {
  const model = new FakeModel()
  const concepts = new FakeConcepts()
  const generation = new FakeGeneration()
  const chat = new ChatWithImagine(model, concepts, generation, clock, limit)
  return { model, concepts, generation, chat }
}

const actor = { id: 'user-1', role: 'user' as const }
const user = (content: string) => ({ actor, messages: [{ role: 'user' as const, content }] })
const draw = { type: 'call' as const, name: 'draw_furniture_images', args: { name: 'White desk', description: 'A matte white desk', widthCm: 120, depthCm: 60, heightCm: 75 } }
const offer: ImagineOffer = { name: 'White desk', dims: { w: 120, d: 60, h: 75 }, imageUrls: ['https://s/1.jpg', 'https://s/2.jpg'] }

describe('ChatWithImagine', () => {
  it('streams the reply with the MuatImagine system prompt and both workflow tools', async () => {
    const { model, chat } = setup()
    const events = await collect(chat.start(user('  A teak sofa  ')))
    expect(textOf(events)).toBe('Hello there')
    expect(model.calls[0].system).toBe(IMAGINE_SYSTEM_PROMPT)
    expect(model.calls[0].messages).toEqual([{ role: 'user', content: 'A teak sofa' }])
    expect(model.calls[0].tools?.map(t => t.name)).toEqual(['draw_furniture_images', 'build_3d_model'])
  })

  it('draws the images itself when the model calls draw_furniture_images', async () => {
    const { model, concepts, chat } = setup()
    model.reply = [{ type: 'text', text: 'Drawing it now.' }, draw]
    const events = await collect(chat.start(user('120x60x75 matte white desk')))
    expect(concepts.prompts).toEqual(['A matte white desk'])
    expect(workflows(events)).toEqual([
      { kind: 'drawing', name: 'White desk', dims: { w: 120, d: 60, h: 75 } },
      { kind: 'images', name: 'White desk', dims: { w: 120, d: 60, h: 75 }, imageUrls: ['https://s/1.jpg', 'https://s/2.jpg'] },
    ])
  })

  it('turns a drawing failure into a message for the shopper', async () => {
    const { model, concepts, chat } = setup()
    model.reply = [draw]
    concepts.failure = new QuotaExceededError('Daily limit reached')
    const events = await collect(chat.start(user('desk')))
    expect(workflows(events).at(-1)).toEqual({ kind: 'drawFailed', name: 'White desk', message: 'Daily limit reached' })
  })

  it('refuses to draw without all three sizes', async () => {
    const { model, concepts, chat } = setup()
    model.reply = [{ ...draw, args: { ...draw.args, heightCm: undefined } }]
    const events = await collect(chat.start(user('desk')))
    expect(concepts.prompts).toEqual([])
    expect(workflows(events)[0].kind).toBe('drawFailed')
  })

  it('sends the chosen offered image to Hi3D when the model calls build_3d_model', async () => {
    const { model, generation, chat } = setup()
    model.reply = [{ type: 'call', name: 'build_3d_model', args: { option: 2 } }]
    const events = await collect(chat.start({ ...user('the second one'), offer }))
    expect(generation.imageUrls).toEqual([['https://s/2.jpg']])
    expect(workflows(events)).toEqual([
      { kind: 'building', name: 'White desk', dims: { w: 120, d: 60, h: 75 }, imageUrl: 'https://s/2.jpg', option: 2, jobId: 'job1' },
    ])
  })

  it('does not build when there is no such offered image', async () => {
    const { model, generation, chat } = setup()
    model.reply = [{ type: 'call', name: 'build_3d_model', args: { option: 3 } }]
    const events = await collect(chat.start({ ...user('the third'), offer }))
    expect(generation.imageUrls).toEqual([])
    expect(workflows(events)[0].kind).toBe('buildFailed')
  })

  it('rejects empty, assistant-last and over-long conversations before streaming', () => {
    const { chat } = setup()
    expect(() => chat.start({ actor, messages: [] })).toThrow(ValidationError)
    expect(() => chat.start({ actor, messages: [{ role: 'user', content: 'hi' }, { role: 'assistant', content: 'yo' }] })).toThrow(ValidationError)
    expect(() => chat.start(user('   '))).toThrow(ValidationError)
    expect(() => chat.start(user('x'.repeat(2001)))).toThrow(ValidationError)
  })

  it('trims long histories to the latest turns, starting on a user message', async () => {
    const { model, chat } = setup()
    const messages: ChatMessage[] = Array.from({ length: MAX_HISTORY_MESSAGES + 5 }, (_, i) => ({
      role: i % 2 === 0 ? 'user' : 'assistant',
      content: `m${i}`,
    }))
    await collect(chat.start({ actor, messages }))
    const sent = model.calls[0].messages
    expect(sent.length).toBeLessThanOrEqual(MAX_HISTORY_MESSAGES)
    expect(sent[0].role).toBe('user')
    expect(sent.at(-1)).toEqual(messages.at(-1))
  })

  it('enforces the rolling daily limit', () => {
    let now = '2026-12-05T08:00:00Z'
    const { chat } = setup(2, { now: () => new Date(now) })
    chat.start(user('hi'))
    chat.start(user('hi'))
    expect(() => chat.start(user('hi'))).toThrow(QuotaExceededError)
    now = '2026-12-06T08:00:01Z'
    expect(() => chat.start(user('hi'))).not.toThrow()
  })
})
