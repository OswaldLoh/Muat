import 'server-only'
import Anthropic from '@anthropic-ai/sdk'
import { betaZodOutputFormat } from '@anthropic-ai/sdk/helpers/beta/zod'
import { z } from 'zod'
import { ServiceUnavailableError } from '@/application/errors'
import type { ImageMediaType, ListingDetails, ListingExtractor } from '@/application/ports/listing-extractor'

const MODEL = 'claude-opus-5-5'

const listingSchema = z.object({
  name: z.string().nullable(),
  priceRM: z.number().nullable(),
  sellerName: z.string().nullable(),
  widthCm: z.number().nullable(),
  depthCm: z.number().nullable(),
  heightCm: z.number().nullable(),
})

const SYSTEM = `You read furniture product photos, price tags and marketplace screenshots (Shopee, Lazada, IKEA, Facebook Marketplace, store tags) for a Malaysian room-planning app.

Extract:
- name: a short product name a shopper would recognise, e.g. "3-seater fabric sofa". Include the material or style only if visible.
- priceRM: the selling price in Malaysian ringgit as a plain number (1299 for "RM 1,299.00"). If several prices show, use the current/discounted one. Null if the price is in another currency or not shown.
- sellerName: the shop or brand selling it, if shown.
- widthCm, depthCm, heightCm: the item's overall size in centimetres. Width is the widest horizontal side seen from the front, depth is front to back, height is floor to top. Convert mm, m or inches to cm. Listings often write sizes as "W200 x D88 x H82" or "200 x 88 x 82 cm" in W × D × H order.

Only report what the image actually shows. Use null for anything that is not visible or that you would have to guess: the shopper confirms every value, and a wrong size is worse than a missing one.`

const toNullablePositive = (v: number | null) => (v !== null && Number.isFinite(v) && v > 0 ? Math.round(v * 10) / 10 : null)

/** Reads name, price, seller and W × D × H from an image with Claude vision and structured output. */
export class VisionListingExtractor implements ListingExtractor {
  private readonly client: Anthropic

  constructor(apiKey: string) {
    this.client = new Anthropic({ apiKey })
  }

  async extract(input: { image: { bytes: Uint8Array; mediaType: ImageMediaType } }): Promise<ListingDetails> {
    let response
    try {
      response = await this.client.beta.messages.parse({
        model: MODEL,
        max_tokens: 16000,
        // A refused request is re-run on a fallback model chosen by refusal category.
        betas: ['server-side-fallback-2026-07-01'],
        fallbacks: 'default',
        output_config: { effort: 'low', format: betaZodOutputFormat(listingSchema) },
        system: SYSTEM,
        messages: [
          {
            role: 'user',
            content: [
              {
                type: 'image',
                source: {
                  type: 'base64',
                  media_type: input.image.mediaType,
                  data: Buffer.from(input.image.bytes).toString('base64'),
                },
              },
              { type: 'text', text: 'Extract the listing details from this image.' },
            ],
          },
        ],
      })
    } catch (error) {
      if (error instanceof Anthropic.AuthenticationError) {
        throw new ServiceUnavailableError('The LLM API key was rejected; check LLM_API_KEY')
      }
      if (error instanceof Anthropic.RateLimitError) {
        throw new ServiceUnavailableError('The LLM provider is rate limiting requests; try again shortly')
      }
      if (error instanceof Anthropic.APIError) {
        throw new ServiceUnavailableError(`Reading the listing failed (${error.status ?? 'network'}): ${error.message}`)
      }
      throw error
    }

    const parsed = response.stop_reason === 'refusal' ? null : response.parsed_output
    if (!parsed) return { name: null, priceRM: null, sellerName: null, dims: { w: null, d: null, h: null } }
    return {
      name: parsed.name?.trim() || null,
      priceRM: parsed.priceRM !== null && parsed.priceRM >= 0 ? parsed.priceRM : null,
      sellerName: parsed.sellerName?.trim() || null,
      dims: {
        w: toNullablePositive(parsed.widthCm),
        d: toNullablePositive(parsed.depthCm),
        h: toNullablePositive(parsed.heightCm),
      },
    }
  }
}

/** Used when no LLM key is configured, so the rest of the app keeps working. */
export class UnavailableListingExtractor implements ListingExtractor {
  async extract(): Promise<ListingDetails> {
    throw new ServiceUnavailableError('Automatic size reading is not configured (set LLM_API_KEY)')
  }
}
