/** Image-to-3D generation service (Hi3D). */
export interface AssetGenerator {
  start(input: { imageUrls: readonly string[] }): Promise<{ externalJobId: string }>
  status(externalJobId: string): Promise<AssetGenerationStatus>
}

export type AssetGenerationStatus =
  | { state: 'pending'; step: string | null }
  | { state: 'ready'; modelUrl: string }
  | { state: 'failed'; reason: string }
