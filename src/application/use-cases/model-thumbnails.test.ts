import { describe, expect, it } from 'vitest'
import { thumbnailKey } from '@/domain/furniture/model-thumbnail'
import { ValidationError } from '@/domain/shared/errors'
import type { FileStorage, StorageBucket } from '../ports/file-storage'
import type { ModelThumbnailRepository } from '../ports/model-thumbnail-repository'
import { GetModelThumbnails, MAX_THUMBNAIL_BYTES, SaveModelThumbnail } from './model-thumbnails'

class MemoryThumbnails implements ModelThumbnailRepository {
  rows = new Map<string, string>()
  async find(keys: readonly string[]) {
    return Object.fromEntries(keys.filter(k => this.rows.has(k)).map(k => [k, this.rows.get(k)!]))
  }
  async saveIfAbsent(key: string, url: string) {
    if (!this.rows.has(key)) this.rows.set(key, url)
    return this.rows.get(key)!
  }
}

const uploads: string[] = []
const storage = {
  upload: async (input: { bucket: StorageBucket; path: string }) => {
    uploads.push(`${input.bucket}/${input.path}`)
    return { url: `https://storage/${input.bucket}/${input.path}` }
  },
} as unknown as FileStorage

let n = 0
const ids = { next: () => `id-${++n}` }
const clock = { now: () => new Date('2026-12-05T00:00:00Z') }
const png = (extra = 8) => new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, ...new Array(extra).fill(0)])
const dims = { w: 200, d: 90, h: 80 }

describe('model thumbnails', () => {
  it('keys a snapshot by model and size, ignoring float noise below a millimetre', () => {
    expect(thumbnailKey('https://x/m.glb', dims)).toBe('https://x/m.glb#200x90x80')
    expect(thumbnailKey('https://x/m.glb', { w: 200.0001, d: 90, h: 80 })).toBe(thumbnailKey('https://x/m.glb', dims))
    expect(thumbnailKey('https://x/m.glb', { w: 210, d: 90, h: 80 })).not.toBe(thumbnailKey('https://x/m.glb', dims))
  })

  it('stores a PNG under a server-chosen path and finds it again', async () => {
    const repo = new MemoryThumbnails()
    const saved = await new SaveModelThumbnail(repo, storage, ids, clock).execute({ modelUrl: 'https://x/m.glb', dims, png: png() })
    expect(saved.url).toMatch(/^https:\/\/storage\/uploads\/thumbnails\/id-\d+\.png$/)
    expect(await new GetModelThumbnails(repo).execute({ keys: [saved.key, 'other'] })).toEqual({ [saved.key]: saved.url })
  })

  it('keeps the first snapshot of a model and does not upload a second one', async () => {
    const repo = new MemoryThumbnails()
    const save = new SaveModelThumbnail(repo, storage, ids, clock)
    const first = await save.execute({ modelUrl: 'https://x/a.glb', dims, png: png() })
    const before = uploads.length
    const second = await save.execute({ modelUrl: 'https://x/a.glb', dims, png: png(20) })
    expect(second.url).toBe(first.url)
    expect(uploads.length).toBe(before)
  })

  it('refuses anything that is not a small PNG', async () => {
    const save = new SaveModelThumbnail(new MemoryThumbnails(), storage, ids, clock)
    await expect(save.execute({ modelUrl: 'https://x/m.glb', dims, png: new Uint8Array([1, 2, 3]) })).rejects.toBeInstanceOf(ValidationError)
    await expect(save.execute({ modelUrl: 'https://x/m.glb', dims, png: new Uint8Array() })).rejects.toBeInstanceOf(ValidationError)
    await expect(save.execute({ modelUrl: 'https://x/m.glb', dims, png: png(MAX_THUMBNAIL_BYTES) })).rejects.toBeInstanceOf(ValidationError)
  })
})
