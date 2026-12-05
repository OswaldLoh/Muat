import 'server-only'
import type { SupabaseClient } from '@supabase/supabase-js'
import type { ModelThumbnailRepository } from '@/application/ports/model-thumbnail-repository'

type Row = { key: string; image_url: string }

export class SupabaseModelThumbnailRepository implements ModelThumbnailRepository {
  constructor(private readonly db: SupabaseClient) {}

  async find(keys: readonly string[]): Promise<Record<string, string>> {
    const found: Record<string, string> = {}
    // Keys are long URLs; small batches keep the request URL well under server limits.
    for (let i = 0; i < keys.length; i += 40) {
      const { data, error } = await this.db.from('model_thumbnails').select('key, image_url').in('key', keys.slice(i, i + 40)).returns<Row[]>()
      if (error) throw new Error(`Reading model thumbnails failed: ${error.message}`)
      for (const r of data ?? []) found[r.key] = r.image_url
    }
    return found
  }

  async saveIfAbsent(key: string, imageUrl: string, now: Date): Promise<string> {
    const { error } = await this.db
      .from('model_thumbnails')
      .upsert({ key, image_url: imageUrl, created_at: now.toISOString() }, { onConflict: 'key', ignoreDuplicates: true })
    if (error) throw new Error(`Saving a model thumbnail failed: ${error.message}`)
    return (await this.find([key]))[key] ?? imageUrl
  }
}
