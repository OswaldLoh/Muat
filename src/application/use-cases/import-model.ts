import type { Dimensions } from '@/domain/shared/dimensions'
import { ValidationError } from '@/domain/shared/errors'
import type { FileStorage } from '../ports/file-storage'
import type { ModelProcessor } from '../ports/model-processor'
import type { IdGenerator } from '../ports/system'

const maxBytes = 50 * 1024 * 1024

const isGlb = (bytes: Uint8Array) =>
  bytes.byteLength >= 12 && bytes[0] === 0x67 && bytes[1] === 0x6c && bytes[2] === 0x54 && bytes[3] === 0x46 // "glTF"

/**
 * Brings in a GLB generated outside the API (Hi3D Agent, a seller's own model). It goes through
 * the same normaliser as API-generated models, so the editor treats both the same way.
 */
export class ImportModel {
  constructor(
    private readonly processor: ModelProcessor,
    private readonly storage: FileStorage,
    private readonly ids: IdGenerator,
  ) {}

  async execute(input: { bytes: Uint8Array }): Promise<{ modelUrl: string; nativeSize: Dimensions }> {
    if (input.bytes.byteLength > maxBytes) throw new ValidationError('Model is larger than 50 MB')
    if (!isGlb(input.bytes)) throw new ValidationError('Expected a binary glTF (.glb) file')
    const { glb, nativeSize } = await this.processor.normalizeBytes({ bytes: input.bytes })
    const { url } = await this.storage.upload({
      bucket: 'models',
      path: `${this.ids.next()}.glb`,
      bytes: glb,
      contentType: 'model/gltf-binary',
    })
    return { modelUrl: url, nativeSize }
  }
}
