import { describe, expect, it } from 'vitest'
import type { ChatMessage } from '@/domain/imagine/chat'
import { MAX_HISTORY_MESSAGES } from '@/domain/imagine/chat'
import { ValidationError } from '@/domain/shared/errors'
import { QuotaExceededError } from '../errors'
import type { ChatModel } from '../ports/chat-model'
import { ChatWithImagine, IMAGINE_SYSTEM_PROMPT } from './imagine-chat'

class FakeModel implements ChatModel {
  calls: { system: string; messages: ChatMessage[] }[] = []
  async *stream(input: { system: string; messages: ChatMessage[] }) {
    this.calls.push(input)
    yield 'Hello'
    yield ' there'
  }
}

const at = (iso: string) => ({ now: () => new Date(iso) })
const collect = async (chunks: AsyncIterable<string>) => {
  let text = ''
  for await (const c of chunks) text += c
  return text
}

describe('ChatWithImagine', () => {
  it('streams the reply with the MuatImagine system prompt', async () => {
    const model = new FakeModel()
    const chat = new ChatWithImagine(model, at('2026-12-05T08:00:00Z'), 10)
    const text = await collect(chat.start({ messages: [{ role: 'user', content: '  A teak sofa  ' }] }))
    expect(text).toBe('Hello there')
    expect(model.calls[0].system).toBe(IMAGINE_SYSTEM_PROMPT)
    expect(model.calls[0].messages).toEqual([{ role: 'user', content: 'A teak sofa' }])
  })

  it('rejects empty, assistant-last and over-long conversations before streaming', () => {
    const chat = new ChatWithImagine(new FakeModel(), at('2026-12-05T08:00:00Z'), 10)
    expect(() => chat.start({ messages: [] })).toThrow(ValidationError)
    expect(() => chat.start({ messages: [{ role: 'user', content: 'hi' }, { role: 'assistant', content: 'yo' }] })).toThrow(ValidationError)
    expect(() => chat.start({ messages: [{ role: 'user', content: '   ' }] })).toThrow(ValidationError)
    expect(() => chat.start({ messages: [{ role: 'user', content: 'x'.repeat(2001) }] })).toThrow(ValidationError)
  })

  it('trims long histories to the latest turns, starting on a user message', async () => {
    const model = new FakeModel()
    const chat = new ChatWithImagine(model, at('2026-12-05T08:00:00Z'), 10)
    const messages: ChatMessage[] = Array.from({ length: MAX_HISTORY_MESSAGES + 5 }, (_, i) => ({
      role: i % 2 === 0 ? 'user' : 'assistant',
      content: `m${i}`,
    }))
    await collect(chat.start({ messages }))
    const sent = model.calls[0].messages
    expect(sent.length).toBeLessThanOrEqual(MAX_HISTORY_MESSAGES)
    expect(sent[0].role).toBe('user')
    expect(sent.at(-1)).toEqual(messages.at(-1))
  })

  it('enforces the rolling daily limit', () => {
    let now = '2026-12-05T08:00:00Z'
    const chat = new ChatWithImagine(new FakeModel(), { now: () => new Date(now) }, 2)
    const msg = { messages: [{ role: 'user' as const, content: 'hi' }] }
    chat.start(msg)
    chat.start(msg)
    expect(() => chat.start(msg)).toThrow(QuotaExceededError)
    now = '2026-12-06T08:00:01Z'
    expect(() => chat.start(msg)).not.toThrow()
  })
})
