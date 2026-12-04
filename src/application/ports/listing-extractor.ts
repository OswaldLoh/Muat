/** Reads product details from a store photo, price tag or marketplace screenshot. */
export interface ListingExtractor {
  extract(input: { imageUrl: string }): Promise<ListingDetails>
}

/** Every field is optional: the user confirms or fills in what the AI could not read. */
export type ListingDetails = {
  name: string | null
  priceRM: number | null
  sellerName: string | null
  dims: { w: number | null; d: number | null; h: number | null }
}
