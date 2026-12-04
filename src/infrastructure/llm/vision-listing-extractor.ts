import 'server-only'
import type { ListingDetails, ListingExtractor } from '@/application/ports/listing-extractor'

/**
 * Vision-LLM adapter that reads name, price, seller and W × D × H from an image.
 *
 * NOT WIRED YET: pick the LLM provider your team has a key for, then implement `extract` to
 * return ListingDetails as JSON (null for anything the model cannot read).
 */
export class VisionListingExtractor implements ListingExtractor {
  constructor(private readonly apiKey: string) {}

  async extract(input: { imageUrl: string }): Promise<ListingDetails> {
    void input
    throw new Error('VisionListingExtractor.extract is not implemented: add the LLM provider call')
  }
}
