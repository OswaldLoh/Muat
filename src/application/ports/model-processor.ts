import type { Dimensions } from '@/domain/shared/dimensions'

/** Turns a raw generated model into a clean GLB: centred, base on the floor, compacted. */
export interface ModelProcessor {
  normalize(input: { sourceUrl: string }): Promise<{ glb: Uint8Array; nativeSize: Dimensions }>
}
