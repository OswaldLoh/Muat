import 'server-only'
import type { AssetGenerationStatus, AssetGenerator } from '@/application/ports/asset-generator'

/**
 * Hi3D image-to-3D adapter.
 *
 * NOT WIRED YET: Hi3D API access and its documentation still need to be confirmed with Hi3D
 * (ask at the Creator Workshop, 5 Dec 13:00). Fill in `start` and `status` from their API docs;
 * nothing else in the app needs to change. The adapter must request GLB output.
 */
export class Hi3DAssetGenerator implements AssetGenerator {
  constructor(private readonly apiKey: string) {}

  async start(input: { imageUrls: readonly string[] }): Promise<{ externalJobId: string }> {
    void input
    throw new Error('Hi3DAssetGenerator.start is not implemented: add the Hi3D API call')
  }

  async status(externalJobId: string): Promise<AssetGenerationStatus> {
    void externalJobId
    throw new Error('Hi3DAssetGenerator.status is not implemented: add the Hi3D API call')
  }
}
