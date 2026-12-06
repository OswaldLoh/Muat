import 'server-only'
import type { GeneratedImage, ImageGenerator } from '@/application/ports/image-generator'
import { ServiceUnavailableError } from '@/application/errors'
import { ValidationError } from '@/domain/shared/errors'

const BASE_URL = 'https://gen.pollinations.ai/image/'
const DRAW_FAILED = "Pollinations couldn't draw the image right now. Try again."

/**
 * Z-Image Turbo: flat 0.004 pollen (~US$0.004) per image at any size up to 1536 × 1536, so the
 * largest square gives Hi3D the most detail for free. Override with POLLINATIONS_IMAGE_MODEL /
 * POLLINATIONS_IMAGE_SIZE (models and limits: GET https://gen.pollinations.ai/image/models).
 */
export const DEFAULT_POLLINATIONS_IMAGE_MODEL = 'z-image-turbo'
export const DEFAULT_POLLINATIONS_IMAGE_SIZE = 1536

/** The concepts route has 120 s: up to 20 s for the brief, this for the images, the rest for the upload. */
const REQUEST_TIMEOUT_MS = 90_000

type ErrorBody = { error?: { code?: string; message?: string } }

/** Draws one square product shot with Pollinations (synchronous GET that returns the image bytes). */
export class PollinationsImageGenerator implements ImageGenerator {
  constructor(
    private readonly key: string,
    private readonly model: string = DEFAULT_POLLINATIONS_IMAGE_MODEL,
    private readonly size: number = DEFAULT_POLLINATIONS_IMAGE_SIZE,
    private readonly randomSeed: () => number = () => Math.floor(Math.random() * 2_147_483_647),
  ) {}

  async generate(input: { prompt: string }): Promise<GeneratedImage> {
    // A fresh seed per call: the same prompt and seed would return the same (cached) image, and the
    // shopper is shown two options to choose from.
    const query = new URLSearchParams({ model: this.model, width: String(this.size), height: String(this.size), seed: String(this.randomSeed()) })
    let response: Response
    try {
      response = await fetch(`${BASE_URL}${encodeURIComponent(input.prompt)}?${query}`, {
        headers: { Authorization: `Bearer ${this.key}` },
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      })
    } catch (error) {
      if (error instanceof Error && error.name === 'TimeoutError') {
        throw this.unavailable('request timed out', 'Pollinations is taking too long to draw the image. Try again in a minute.')
      }
      throw this.unavailable(`unreachable: ${error instanceof Error ? error.message : error}`)
    }
    if (!response.ok) throw await this.toError(response)

    const bytes = new Uint8Array(await response.arrayBuffer())
    const contentType = sniffImageType(bytes)
    if (!contentType) throw this.unavailable(`response is not a JPEG, PNG or WebP image (${response.headers.get('content-type')})`)
    return { bytes, contentType }
  }

  private async toError(response: Response): Promise<Error> {
    const body = (await response.json().catch(() => null)) as ErrorBody | null
    const code = body?.error?.code
    const detail = `HTTP ${response.status} ${code ?? ''}: ${body?.error?.message ?? 'no message'}`
    if (response.status === 422 || code === 'content_blocked') {
      return new ValidationError("Pollinations' safety filter blocked this description. Describe the item differently and try again.")
    }
    if (response.status === 401 || response.status === 403) {
      return this.unavailable(detail, 'The Pollinations API key was refused. Check POLLINATIONS_API_KEY.')
    }
    if (response.status === 402) {
      return this.unavailable(detail, 'The Pollinations balance is used up. Top up at enter.pollinations.ai, or upload a photo instead.')
    }
    if (response.status === 429) return this.unavailable(detail, 'Pollinations is busy. Try again in a minute.')
    return this.unavailable(detail)
  }

  private unavailable(detail: string, message = DRAW_FAILED): ServiceUnavailableError {
    console.error('[muat] Pollinations image generation failed:', detail)
    return new ServiceUnavailableError(message)
  }
}

/** Read the magic bytes rather than trust the Content-Type header. */
export function sniffImageType(b: Uint8Array): string | null {
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return 'image/jpeg'
  if (b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47) return 'image/png'
  const ascii = (from: number, to: number) => String.fromCharCode(...b.subarray(from, to))
  if (ascii(0, 4) === 'RIFF' && ascii(8, 12) === 'WEBP') return 'image/webp'
  return null
}
