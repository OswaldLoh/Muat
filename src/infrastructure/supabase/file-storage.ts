import 'server-only'
import type { SupabaseClient } from '@supabase/supabase-js'
import type { FileStorage, StorageBucket, StoredFile } from '@/application/ports/file-storage'
import { ValidationError } from '@/domain/shared/errors'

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
