import { ValidationError } from '@/domain/shared/errors'
import type { FileStorage, UploadTarget } from '../ports/file-storage'
import type { IdGenerator } from '../ports/system'

const allowedTypes: Record<string, string> = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' }
export const MAX_IMAGE_BYTES = 10 * 1024 * 1024

/**
 * Stores a furniture photo or marketplace screenshot so the AI services can read it by URL.
 * The browser uploads the image straight to storage (phone photos can pass the app server's
 * 4.5 MB body limit); this hands out the target and the URL the image will have.
 */
export class UploadImage {
  constructor(
    private readonly storage: FileStorage,
    private readonly ids: IdGenerator,
  ) {}

  async execute(input: { contentType: string; size: number }): Promise<{ upload: UploadTarget; url: string }> {
    const ext = allowedTypes[input.contentType]
    if (!ext) throw new ValidationError(`Unsupported image type ${input.contentType || 'unknown'}; use JPEG, PNG or WebP`)
    if (!Number.isFinite(input.size) || input.size <= 0) throw new ValidationError('The image file is empty')
    if (input.size > MAX_IMAGE_BYTES) throw new ValidationError('Image is larger than 10 MB')
    return this.storage.createUploadTarget({
      bucket: 'uploads',
      path: `${this.ids.next()}.${ext}`,
      contentType: input.contentType,
      maxBytes: MAX_IMAGE_BYTES,
    })
  }
}
