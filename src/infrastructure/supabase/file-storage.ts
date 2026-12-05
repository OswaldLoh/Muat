import 'server-only'
import type { SupabaseClient } from '@supabase/supabase-js'
import type { FileStorage, StorageBucket, StoredFile, UploadTarget } from '@/application/ports/file-storage'
import { NotFoundError, ValidationError } from '@/domain/shared/errors'

const buckets: readonly StorageBucket[] = ['uploads', 'models']

/** Uses public Supabase Storage buckets named after StorageBucket ('uploads', 'models'). */
export class SupabaseFileStorage implements FileStorage {
  constructor(private readonly db: SupabaseClient) {}

  async upload(input: { bucket: StorageBucket; path: string; bytes: Uint8Array; contentType: string }) {
    const bucket = this.db.storage.from(input.bucket)
    const { error } = await bucket.upload(input.path, input.bytes, { contentType: input.contentType, upsert: true })
    if (error) throw new Error(`Uploading ${input.bucket}/${input.path} failed: ${error.message}`)
    return { url: bucket.getPublicUrl(input.path).data.publicUrl }
  }

  /**
   * A signed upload URL (valid 2 hours, one path, no overwrite). The bucket's own file_size_limit
   * and allowed_mime_types (migration 0004) enforce size and type, so maxBytes is not needed here.
   */
  async createUploadTarget(input: { bucket: StorageBucket; path: string; contentType: string; maxBytes: number }) {
    const bucket = this.db.storage.from(input.bucket)
    const { data, error } = await bucket.createSignedUploadUrl(input.path)
    if (error || !data) throw new Error(`Signing an upload to ${input.bucket}/${input.path} failed: ${error?.message ?? 'no data'}`)
    const upload: UploadTarget = { url: data.signedUrl, headers: { 'Content-Type': input.contentType, 'x-upsert': 'false' } }
    return { upload, url: bucket.getPublicUrl(input.path).data.publicUrl }
  }

  owns(url: string): boolean {
    const base = process.env.SUPABASE_URL?.trim()
    return Boolean(base) && url.startsWith(`${base!.replace(/\/$/, '')}/storage/v1/object/public/`)
  }

  async readObject(input: { bucket: StorageBucket; path: string }): Promise<StoredFile> {
    const { data, error } = await this.db.storage.from(input.bucket).download(input.path)
    if (error && /not.?found/i.test(error.message)) throw new NotFoundError('Upload not found; try uploading again')
    if (error || !data) throw new Error(`Reading ${input.bucket}/${input.path} failed: ${error?.message ?? 'no data'}`)
    return { bytes: new Uint8Array(await data.arrayBuffer()), contentType: data.type }
  }

  async remove(input: { bucket: StorageBucket; path: string }) {
    const { error } = await this.db.storage.from(input.bucket).remove([input.path])
    if (error) throw new Error(`Deleting ${input.bucket}/${input.path} failed: ${error.message}`)
  }

  async read(url: string): Promise<StoredFile> {
    for (const name of buckets) {
      const bucket = this.db.storage.from(name)
      const prefix = bucket.getPublicUrl('').data.publicUrl.replace(/\/?$/, '/')
      if (!url.startsWith(prefix)) continue
      const path = decodeURIComponent(url.slice(prefix.length))
      const { data, error } = await bucket.download(path)
      if (error || !data) throw new Error(`Reading ${name}/${path} failed: ${error?.message ?? 'no data'}`)
      return { bytes: new Uint8Array(await data.arrayBuffer()), contentType: data.type }
    }
    throw new ValidationError('That file was not uploaded to Muat')
  }
}
