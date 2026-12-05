import type { Dimensions } from '@/domain/shared/dimensions'
import { ValidationError } from '@/domain/shared/errors'
import type { FileStorage, UploadTarget } from '../ports/file-storage'
import type { ModelProcessor } from '../ports/model-processor'
import type { IdGenerator } from '../ports/system'

export const MAX_MODEL_BYTES = 100 * 1024 * 1024
const GLB_TYPE = 'model/gltf-binary'

/** Raw uploads wait here until they are normalised, then they are deleted. */
const INCOMING_DIR = 'incoming'
const incomingPath = /^incoming\/[A-Za-z0-9-]{1,64}\.glb$/

const isGlb = (bytes: Uint8Array) =>
  bytes.byteLength >= 12 && bytes[0] === 0x67 && bytes[1] === 0x6c && bytes[2] === 0x54 && bytes[3] === 0x46 // "glTF"

const tooLarge = () => new ValidationError(`Model is larger than ${MAX_MODEL_BYTES / 1024 / 1024} MB`)

/**
 * Brings in a GLB generated outside the API (Hi3D Agent, a seller's own model). It goes through
 * the same normaliser as API-generated models, so the editor treats both the same way.
 *
 * Two steps, because the file is too large to send through the app server:
 * 1. prepare: the browser gets a one-time target and uploads the raw GLB straight to storage.
 * 2. execute: the server reads that raw file, normalises it, stores the result and deletes the raw file.
 */
export class ImportModel {
  constructor(
    private readonly processor: ModelProcessor,
    private readonly storage: FileStorage,
    private readonly ids: IdGenerator,
  ) {}

  async prepare(input: { size: number }): Promise<{ path: string; upload: UploadTarget }> {
    if (!Number.isFinite(input.size) || input.size <= 0) throw new ValidationError('The model file is empty')
    if (input.size > MAX_MODEL_BYTES) throw tooLarge()
    const path = `${INCOMING_DIR}/${this.ids.next()}.glb`
    const { upload } = await this.storage.createUploadTarget({
      bucket: 'models',
      path,
      contentType: GLB_TYPE,
      maxBytes: MAX_MODEL_BYTES,
    })
    return { path, upload }
  }

  async execute(input: { path: string }): Promise<{ modelUrl: string; nativeSize: Dimensions }> {
    if (!incomingPath.test(input.path)) throw new ValidationError('Unknown upload')
    const raw = { bucket: 'models', path: input.path } as const
    try {
      const { bytes } = await this.storage.readObject(raw)
      if (bytes.byteLength > MAX_MODEL_BYTES) throw tooLarge()
      if (!isGlb(bytes)) throw new ValidationError('Expected a binary glTF (.glb) file')
      const { glb, nativeSize } = await this.processor.normalizeBytes({ bytes })
      const { url } = await this.storage.upload({
        bucket: 'models',
        path: `${this.ids.next()}.glb`,
        bytes: glb,
        contentType: GLB_TYPE,
      })
      return { modelUrl: url, nativeSize }
    } finally {
      await this.storage.remove(raw).catch(error => console.warn(`[muat] Could not delete ${raw.path}`, error))
    }
  }
}
