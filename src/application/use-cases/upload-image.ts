import { ValidationError } from '@/domain/shared/errors'
import type { FileStorage } from '../ports/file-storage'
import type { IdGenerator } from '../ports/system'

const allowedTypes: Record<string, string> = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' }
const maxBytes = 10 * 1024 * 1024

/** Stores a furniture photo or marketplace screenshot so the AI services can read it by URL. */
export class UploadImage {
  constructor(
    private readonly storage: FileStorage,
    private readonly ids: IdGenerator,
  ) {}

  async execute(input: { bytes: Uint8Array; contentType: string }): Promise<{ url: string }> {
    const ext = allowedTypes[input.contentType]
    if (!ext) throw new ValidationError(`Unsupported image type ${input.contentType}; use JPEG, PNG or WebP`)
    if (input.bytes.byteLength > maxBytes) throw new ValidationError('Image is larger than 10 MB')
    return this.storage.upload({
      bucket: 'uploads',
      path: `${this.ids.next()}.${ext}`,
      bytes: input.bytes,
      contentType: input.contentType,
    })
  }
}
