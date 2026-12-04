import { ValidationError } from '@/domain/shared/errors'
import type { FileStorage } from '../ports/file-storage'
import type { ImageMediaType, ListingDetails, ListingExtractor } from '../ports/listing-extractor'

const mediaTypes: readonly ImageMediaType[] = ['image/jpeg', 'image/png', 'image/webp']

/** Reads name, price and W × D × H from an image previously stored with UploadImage. */
export class ExtractListingDetails {
  constructor(
    private readonly storage: FileStorage,
    private readonly extractor: ListingExtractor,
  ) {}

  async execute(input: { imageUrl: string }): Promise<ListingDetails> {
    const file = await this.storage.read(input.imageUrl)
    const mediaType = mediaTypes.find(t => t === file.contentType)
    if (!mediaType) throw new ValidationError(`Cannot read ${file.contentType}; use JPEG, PNG or WebP`)
    return this.extractor.extract({ image: { bytes: file.bytes, mediaType } })
  }
}
