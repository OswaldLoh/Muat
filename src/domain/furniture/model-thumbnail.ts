import type { Dimensions } from '../shared/dimensions'

/**
 * A model's picture depends on its file and on the true size it is stretched to, so a snapshot is
 * stored per model URL + W × D × H. Sizes are rounded to the millimetre so tiny float noise from
 * editing does not produce a new snapshot.
 */
export function thumbnailKey(modelUrl: string, dims: Dimensions): string {
  const r = (v: number) => Math.round(v * 10) / 10
  return `${modelUrl}#${r(dims.w)}x${r(dims.d)}x${r(dims.h)}`
}

/** Longest key accepted (a long Supabase URL plus the size). */
export const MAX_THUMBNAIL_KEY_LENGTH = 2200
