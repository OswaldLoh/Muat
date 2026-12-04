import type { GenerationJob } from '@/domain/generation/generation-job'

export interface GenerationJobRepository {
  /** Throws NotFoundError when the job does not exist. */
  get(id: string): Promise<GenerationJob>
  save(job: GenerationJob): Promise<void>
}
