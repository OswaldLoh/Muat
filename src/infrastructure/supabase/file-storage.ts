import 'server-only'
import type { SupabaseClient } from '@supabase/supabase-js'
import type { FileStorage, StorageBucket } from '@/application/ports/file-storage'

/** Uses public Supabase Storage buckets named after StorageBucket ('uploads', 'models'). */
export class SupabaseFileStorage implements FileStorage {
  constructor(private readonly db: SupabaseClient) {}

  async upload(input: { bucket: StorageBucket; path: string; bytes: Uint8Array; contentType: string }) {
    const bucket = this.db.storage.from(input.bucket)
    const { error } = await bucket.upload(input.path, input.bytes, { contentType: input.contentType, upsert: true })
    if (error) throw new Error(`Uploading ${input.bucket}/${input.path} failed: ${error.message}`)
    return { url: bucket.getPublicUrl(input.path).data.publicUrl }
  }
}
