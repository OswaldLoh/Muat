import { afterEach, describe, expect, it, vi } from 'vitest'

vi.mock('server-only', () => ({}))

const { PollinationsImageGenerator, sniffImageType } = await import('./pollinations-image-generator')
const { ServiceUnavailableError } = await import('@/application/errors')
const { ValidationError } = await import('@/domain/shared/errors')

const JPEG = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 0])
const error = (status: number, code?: string) => new Response(JSON.stringify({ success: false, error: { code, message: 'x' } }), { status })
const generator = () => new PollinationsImageGenerator('sk_test', undefined, undefined, () => 42)

afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

describe('PollinationsImageGenerator', () => {
  it('requests a 1536 square Z-Image Turbo shot with a fresh seed and returns the bytes', async () => {
    const fetch = vi.fn().mockResolvedValueOnce(new Response(JPEG, { headers: { 'content-type': 'image/jpeg' } }))
    vi.stubGlobal('fetch', fetch)

    await expect(generator().generate({ prompt: 'grey sofa, white background' })).resolves.toEqual({ bytes: JPEG, contentType: 'image/jpeg' })

    const [url, init] = fetch.mock.calls[0]
    const parsed = new URL(url)
    expect(parsed.origin + decodeURIComponent(parsed.pathname)).toBe('https://gen.pollinations.ai/image/grey sofa, white background')
    expect(Object.fromEntries(parsed.searchParams)).toEqual({ model: 'z-image-turbo', width: '1536', height: '1536', seed: '42' })
    expect(init.headers.Authorization).toBe('Bearer sk_test')
  })

  it('maps a blocked prompt to a ValidationError', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValueOnce(error(400, 'content_blocked')))
    await expect(generator().generate({ prompt: 'x' })).rejects.toBeInstanceOf(ValidationError)
  })

  it.each([
    [401, 'Check POLLINATIONS_API_KEY'],
    [402, 'balance is used up'],
    [429, 'busy'],
    [503, "couldn't draw"],
  ])('explains HTTP %i', async (status, message) => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    vi.stubGlobal('fetch', vi.fn().mockResolvedValueOnce(error(status)))
    const failure = generator().generate({ prompt: 'x' })
    await expect(failure).rejects.toBeInstanceOf(ServiceUnavailableError)
    await expect(failure).rejects.toThrow(message)
  })

  it('rejects a response that is not an image', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    vi.stubGlobal('fetch', vi.fn().mockResolvedValueOnce(new Response('<svg/>', { headers: { 'content-type': 'image/svg+xml' } })))
    await expect(generator().generate({ prompt: 'x' })).rejects.toBeInstanceOf(ServiceUnavailableError)
  })
})

describe('sniffImageType', () => {
  it('recognises JPEG, PNG and WebP, and nothing else', () => {
    expect(sniffImageType(JPEG)).toBe('image/jpeg')
    expect(sniffImageType(new Uint8Array([0x89, 0x50, 0x4e, 0x47]))).toBe('image/png')
    expect(sniffImageType(new TextEncoder().encode('RIFF0000WEBPVP8 '))).toBe('image/webp')
    expect(sniffImageType(new TextEncoder().encode('<html>'))).toBeNull()
  })
})
