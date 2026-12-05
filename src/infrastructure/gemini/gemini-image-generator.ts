import 'server-only'
import type { GoogleGenAI } from '@google/genai'
import type { GeneratedImage, ImageGenerator } from '@/application/ports/image-generator'
import { fromCode, toAppError } from './gemini-errors'

const DRAW_FAILED = "Google couldn't draw the image right now. Try again."

/** Best quality Google image model (Nano Banana Pro). Override with GEMINI_IMAGE_MODEL. */
export const DEFAULT_GEMINI_IMAGE_MODEL = 'gemini-3-pro-image'

/**
 * Draws one square 2K product shot with Google's Gemini image models (Interactions API).
 * Nano Banana Pro costs the same at 1K and 2K, so 2K gives Hi3D more detail for free.
 */
export class GeminiImageGenerator implements ImageGenerator {
  constructor(
    private readonly client: GoogleGenAI,
    private readonly model: string = DEFAULT_GEMINI_IMAGE_MODEL,
  ) {}

  async generate(input: { prompt: string }): Promise<GeneratedImage> {
    let interaction
    try {
      interaction = await this.client.interactions.create({
        model: this.model,
        input: input.prompt,
        response_format: { type: 'image', aspect_ratio: '1:1', image_size: '2K', mime_type: 'image/jpeg' },
        store: false,
      })
    } catch (error) {
      throw toAppError(error, DRAW_FAILED)
    }
    if (interaction.status !== 'completed') {
      throw fromCode(String(interaction.errors?.[0]?.code ?? ''), undefined, DRAW_FAILED)
    }
    const image = interaction.output_image
    if (!image?.data) throw fromCode('no_image', undefined, DRAW_FAILED)
    return { bytes: new Uint8Array(Buffer.from(image.data, 'base64')), contentType: image.mime_type ?? 'image/jpeg' }
  }
}
