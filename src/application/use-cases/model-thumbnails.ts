import { MAX_THUMBNAIL_KEY_LENGTH, thumbnailKey } from '@/domain/furniture/model-thumbnail'
import type { Dimensions } from '@/domain/shared/dimensions'
import { ValidationError } from '@/domain/shared/errors'
import type { FileStorage } from '../ports/file-storage'
import type { ModelThumbnailRepository } from '../ports/model-thumbnail-repository'
import type { Clock, IdGenerator } from '../ports/system'

/** A snapshot is a small PNG (512 × 384); anything bigger is not one of ours. */
export const MAX_THUMBNAIL_BYTES = 1024 * 1024
const MAX_LOOKUP_KEYS = 300
const PNG_SIGNATURE = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]

/** Snapshot URLs for the models a page is about to show. */
export class GetModelThumbnails {
  constructor(private readonly thumbnails: ModelThumbnailRepository) {}

  async execute(input: { keys: readonly string[] }): Promise<Record<string, string>> {
    const keys = [...new Set(input.keys)].filter(k => k.length > 0 && k.length <= MAX_THUMBNAIL_KEY_LENGTH)
    if (keys.length === 0) return {}
    if (keys.length > MAX_LOOKUP_KEYS) throw new ValidationError(`Ask for at most ${MAX_LOOKUP_KEYS} thumbnails at once`)
    return this.thumbnails.find(keys)
  }
}

/**
 * Stores a snapshot the browser rendered of a model, so every later visitor gets a plain image
 * instead of loading and drawing the 3D model. The image path is chosen here, never by the client.
 */
export class SaveModelThumbnail {
  constructor(
    private readonly thumbnails: ModelThumbnailRepository,
    private readonly storage: FileStorage,
    private readonly ids: IdGenerator,
    private readonly clock: Clock,
  ) {}

  async execute(input: { modelUrl: string; dims: Dimensions; png: Uint8Array }): Promise<{ key: string; url: string }> {
    const key = thumbnailKey(input.modelUrl, input.dims)
    if (key.length > MAX_THUMBNAIL_KEY_LENGTH) throw new ValidationError('Model URL is too long')
    if (input.png.byteLength === 0) throw new ValidationError('The snapshot is empty')
    if (input.png.byteLength > MAX_THUMBNAIL_BYTES) throw new ValidationError('The snapshot is larger than 1 MB')
    if (!PNG_SIGNATURE.every((b, i) => input.png[i] === b)) throw new ValidationError('The snapshot must be a PNG image')

    const existing = (await this.thumbnails.find([key]))[key]
    if (existing) return { key, url: existing }
    const { url } = await this.storage.upload({ bucket: 'uploads', path: `thumbnails/${this.ids.next()}.png`, bytes: input.png, contentType: 'image/png' })
    return { key, url: await this.thumbnails.saveIfAbsent(key, url, this.clock.now()) }
  }
}
