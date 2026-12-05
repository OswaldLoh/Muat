/** Text-to-image service (Google Nano Banana). Used to draw a furniture concept for Hi3D. */
export interface ImageGenerator {
  /** Draws one image. Throws ValidationError when the provider refuses the prompt. */
  generate(input: { prompt: string }): Promise<GeneratedImage>
}

export type GeneratedImage = { bytes: Uint8Array; contentType: string }
