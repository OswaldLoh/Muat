import { beforeEach, describe, expect, it } from 'vitest'
import type { FileStorage, StorageBucket } from '../ports/file-storage'
import type { ModelProcessor } from '../ports/model-processor'
import { NotFoundError, ValidationError } from '@/domain/shared/errors'
import { ImportModel, MAX_MODEL_BYTES } from './import-model'

class InMemoryStorage implements FileStorage {
  files = new Map<string, Uint8Array>()
  targets: { bucket: StorageBucket; path: string; contentType: string; maxBytes: number }[] = []
  async upload(input: { bucket: StorageBucket; path: string; bytes: Uint8Array }) {
    this.files.set(`${input.bucket}/${input.path}`, input.bytes)
    return { url: `https://storage/${input.bucket}/${input.path}` }
  }
  async read(): Promise<never> {
    throw new Error('not used')
  }
  async createUploadTarget(input: { bucket: StorageBucket; path: string; contentType: string; maxBytes: number }) {
    this.targets.push(input)
    return { upload: { url: `https://signed/${input.path}`, headers: {} }, url: `https://storage/${input.bucket}/${input.path}` }
  }
  async readObject(input: { bucket: StorageBucket; path: string }) {
    const bytes = this.files.get(`${input.bucket}/${input.path}`)
    if (!bytes) throw new NotFoundError('missing')
    return { bytes, contentType: 'model/gltf-binary' }
  }
  owns(url: string) {
    return url.startsWith('https://storage/')
  }
  async remove(input: { bucket: StorageBucket; path: string }) {
    this.files.delete(`${input.bucket}/${input.path}`)
  }
}

const glbBytes = () => new Uint8Array([0x67, 0x6c, 0x54, 0x46, 2, 0, 0, 0, 12, 0, 0, 0])
const processor: ModelProcessor = {
  normalize: async () => {
    throw new Error('not used')
  },
  normalizeBytes: async () => ({ glb: new Uint8Array([9]), nativeSize: { w: 2, d: 1, h: 0.8 } }),
}

describe('ImportModel', () => {
  let storage: InMemoryStorage
  let importModel: ImportModel
  let counter: number

  beforeEach(() => {
    counter = 0
    storage = new InMemoryStorage()
    importModel = new ImportModel(processor, storage, { next: () => `id-${++counter}` })
  })

  it('hands out an upload target under incoming/ that allows 100 MB GLB files', async () => {
    const { path, upload } = await importModel.prepare({ size: 60 * 1024 * 1024 })
    expect(path).toBe('incoming/id-1.glb')
    expect(upload.url).toBe('https://signed/incoming/id-1.glb')
    expect(storage.targets[0]).toEqual({ bucket: 'models', path, contentType: 'model/gltf-binary', maxBytes: MAX_MODEL_BYTES })
    expect(MAX_MODEL_BYTES).toBe(100 * 1024 * 1024)
  })

  it('refuses a file over 100 MB before any upload starts', async () => {
    await expect(importModel.prepare({ size: MAX_MODEL_BYTES + 1 })).rejects.toThrow(ValidationError)
    expect(storage.targets).toHaveLength(0)
  })

  it('normalises the uploaded file, stores the result and deletes the raw upload', async () => {
    const { path } = await importModel.prepare({ size: 12 })
    storage.files.set(`models/${path}`, glbBytes())

    const result = await importModel.execute({ path })

    expect(result).toEqual({ modelUrl: 'https://storage/models/id-2.glb', nativeSize: { w: 2, d: 1, h: 0.8 } })
    expect(storage.files.has(`models/${path}`)).toBe(false)
    expect(storage.files.get('models/id-2.glb')).toEqual(new Uint8Array([9]))
  })

  it('deletes the raw upload even when it is not a GLB', async () => {
    const { path } = await importModel.prepare({ size: 12 })
    storage.files.set(`models/${path}`, new Uint8Array(12))

    await expect(importModel.execute({ path })).rejects.toThrow('Expected a binary glTF (.glb) file')
    expect(storage.files.has(`models/${path}`)).toBe(false)
  })

  it('only reads paths under incoming/, so it cannot touch stored models', async () => {
    storage.files.set('models/id-9.glb', glbBytes())
    await expect(importModel.execute({ path: 'id-9.glb' })).rejects.toThrow(ValidationError)
    await expect(importModel.execute({ path: 'incoming/../id-9.glb' })).rejects.toThrow(ValidationError)
    expect(storage.files.has('models/id-9.glb')).toBe(true)
  })
})
