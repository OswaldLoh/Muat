import 'server-only'
import type { SupabaseClient } from '@supabase/supabase-js'
import type { ConceptRepository } from '@/application/ports/concept-repository'
import type { Concept } from '@/domain/generation/concept'

export class SupabaseConceptRepository implements ConceptRepository {
  constructor(private readonly db: SupabaseClient) {}

  async save(concept: Concept): Promise<void> {
    const { error } = await this.db.from('concepts').insert({
      id: concept.id,
      prompt: concept.prompt,
      name: concept.name,
      image_prompt: concept.imagePrompt,
      image_urls: [...concept.imageUrls],
      created_at: concept.createdAt.toISOString(),
    })
    if (error) throw new Error(`Saving concept ${concept.id} failed: ${error.message}`)
  }

  async countCreatedSince(since: Date): Promise<number> {
    const { count, error } = await this.db
      .from('concepts')
      .select('id', { count: 'exact', head: true })
      .gte('created_at', since.toISOString())
    if (error) throw new Error(`Counting concepts failed: ${error.message}`)
    return count ?? 0
  }
}
