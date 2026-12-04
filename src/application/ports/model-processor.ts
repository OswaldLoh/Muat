import type { Dimensions } from '@/domain/shared/dimensions'

/** Turns a raw model into a clean GLB: centred, base on the floor, compacted. */
export interface ModelProcessor {
  /** Downloads a generated model from the provider's URL. */
  normalize(input: { sourceUrl: string }): Promise<NormalizedModel>
  /** Normalises a GLB the user uploaded (e.g. exported from Hi3D Agent). */
  normalizeBytes(input: { bytes: Uint8Array }): Promise<NormalizedModel>
}

export type NormalizedModel = { glb: Uint8Array; nativeSize: Dimensions }
