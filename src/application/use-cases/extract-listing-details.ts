import type { ListingDetails, ListingExtractor } from '../ports/listing-extractor'

export class ExtractListingDetails {
  constructor(private readonly extractor: ListingExtractor) {}

  execute(input: { imageUrl: string }): Promise<ListingDetails> {
    return this.extractor.extract(input)
  }
}
