import type { Concept } from '@/domain/generation/concept'

export interface ConceptRepository {
  save(concept: Concept): Promise<void>
  /** Concept requests created at or after `since`, for the daily cap. */
  countCreatedSince(since: Date): Promise<number>
}
