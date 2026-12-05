/**
 * One snapshot per 3D model: the key is the model's URL. The picture shows the model at its own
 * proportions (scaled evenly, never stretched), so it is the same whoever sees it first, and
 * resizing an item never makes a new one.
 *
 * Rows saved before this were keyed `<modelUrl>#<W>x<D>x<H>` (one per size an item was ever
 * resized to); they are no longer read.
 */
export function thumbnailKey(modelUrl: string): string {
  return modelUrl
}

/** Longest key accepted (a long Supabase URL). */
export const MAX_THUMBNAIL_KEY_LENGTH = 2200
