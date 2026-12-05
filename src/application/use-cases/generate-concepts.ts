import type { Concept } from '@/domain/generation/concept'
import { ValidationError } from '@/domain/shared/errors'
import { QuotaExceededError } from '../errors'
import type { ConceptBriefWriter } from '../ports/concept-brief-writer'
import type { ConceptRepository } from '../ports/concept-repository'
import type { FileStorage } from '../ports/file-storage'
import type { ImageGenerator } from '../ports/image-generator'
import type { Clock, IdGenerator } from '../ports/system'
import { conceptImagePrompt } from './concept-image-prompt'

const DAY_MS = 24 * 60 * 60 * 1000
export const CONCEPT_PROMPT_MIN = 3
export const CONCEPT_PROMPT_MAX = 500
/** Images drawn per request, for the shopper to choose from. */
export const CONCEPT_OPTIONS = 2

const extensions: Record<string, string> = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' }

export type ConceptResult = {
  id: string
  name: string
  dims: { w: number | null; d: number | null; h: number | null }
  imageUrls: string[]
}

/**
 * Text to furniture images: an LLM reads the description (name, stated size, look), then the image
 * model draws CONCEPT_OPTIONS product shots from a fixed template. The shopper picks one, and it goes
 * to Hi3D like an uploaded photo. Images cost money, so at most `dailyLimit` requests may run in any
 * rolling 24 hours.
 */
export class GenerateConcepts {
  constructor(
    private readonly writer: ConceptBriefWriter,
    private readonly images: ImageGenerator,
    private readonly storage: FileStorage,
    private readonly concepts: ConceptRepository,
    private readonly ids: IdGenerator,
    private readonly clock: Clock,
    private readonly dailyLimit: number,
  ) {}

  async execute(input: { prompt: string }): Promise<ConceptResult> {
    const prompt = input.prompt.replace(/\s+/g, ' ').trim()
    if (prompt.length < CONCEPT_PROMPT_MIN) throw new ValidationError('Describe the item in a few words')
    if (prompt.length > CONCEPT_PROMPT_MAX) throw new ValidationError(`Keep the description under ${CONCEPT_PROMPT_MAX} characters`)

    const recent = await this.concepts.countCreatedSince(new Date(this.clock.now().getTime() - DAY_MS))
    if (recent >= this.dailyLimit) {
      throw new QuotaExceededError(
        `The daily limit of ${this.dailyLimit} image generations is reached. Try again tomorrow, or upload a photo instead.`,
      )
    }

    const brief = await this.writer.write({ text: prompt })
    if (!brief.isHomeItem) throw new ValidationError('Describe a piece of furniture or a home item, e.g. "grey 3-seater fabric sofa"')

    const imagePrompt = conceptImagePrompt(brief.visualDescription)
    const drawn = await Promise.allSettled(Array.from({ length: CONCEPT_OPTIONS }, () => this.images.generate({ prompt: imagePrompt })))
    const images = drawn.flatMap(r => (r.status === 'fulfilled' ? [r.value] : []))
    if (images.length === 0) throw (drawn[0] as PromiseRejectedResult).reason

    const id = this.ids.next()
    const imageUrls = await Promise.all(
      images.map(async (image, i) => {
        const ext = extensions[image.contentType]
        if (!ext) throw new Error(`The image model returned an unsupported type ${image.contentType}`)
        const { url } = await this.storage.upload({ bucket: 'uploads', path: `concept-${id}-${i + 1}.${ext}`, bytes: image.bytes, contentType: image.contentType })
        return url
      }),
    )

    // Saved after the images exist, so failed requests do not count against the cap.
    await this.concepts.save({ id, prompt, name: brief.name, imagePrompt, imageUrls, createdAt: this.clock.now() })
    return { id, name: brief.name, dims: brief.dims, imageUrls }
  }
}
