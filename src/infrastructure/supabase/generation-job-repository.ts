import 'server-only'
import type { SupabaseClient } from '@supabase/supabase-js'
import type { GenerationJobRepository } from '@/application/ports/generation-job-repository'
import type { GenerationJob } from '@/domain/generation/generation-job'
import type { Dimensions } from '@/domain/shared/dimensions'
import { NotFoundError } from '@/domain/shared/errors'

type JobRow = {
  id: string
  project_id: string | null
  owner_id?: string | null
  external_job_id: string
  image_urls: string[]
  status: 'pending' | 'ready' | 'failed'
  step: string | null
  model_url: string | null
  native_size: Dimensions | null
  failure_reason: string | null
  created_at: string
  updated_at: string
}

function toJob(row: JobRow): GenerationJob {
  const base = {
    id: row.id,
    projectId: row.project_id,
    ownerId: row.owner_id ?? null,
    externalJobId: row.external_job_id,
    imageUrls: row.image_urls,
    createdAt: new Date(row.created_at),
    updatedAt: new Date(row.updated_at),
  }
  switch (row.status) {
    case 'pending':
      return { ...base, status: 'pending', step: row.step }
    case 'ready':
      if (!row.model_url || !row.native_size) throw new Error(`Job ${row.id} is ready but has no model`)
      return { ...base, status: 'ready', modelUrl: row.model_url, nativeSize: row.native_size }
    case 'failed':
      return { ...base, status: 'failed', reason: row.failure_reason ?? 'Unknown failure' }
  }
}

function toRow(job: GenerationJob): JobRow {
  return {
    id: job.id,
    project_id: job.projectId,
    owner_id: job.ownerId ?? null,
    external_job_id: job.externalJobId,
    image_urls: [...job.imageUrls],
    status: job.status,
    step: job.status === 'pending' ? job.step : null,
    model_url: job.status === 'ready' ? job.modelUrl : null,
    native_size: job.status === 'ready' ? job.nativeSize : null,
    failure_reason: job.status === 'failed' ? job.reason : null,
    created_at: job.createdAt.toISOString(),
    updated_at: job.updatedAt.toISOString(),
  }
}

export class SupabaseGenerationJobRepository implements GenerationJobRepository {
  constructor(private readonly db: SupabaseClient) {}

  async get(id: string): Promise<GenerationJob> {
    const { data, error } = await this.db.from('generation_jobs').select('*').eq('id', id).maybeSingle<JobRow>()
    if (error) throw new Error(`Loading generation job failed: ${error.message}`)
    if (!data) throw new NotFoundError(`Generation job ${id} not found`)
    return toJob(data)
  }

  async save(job: GenerationJob): Promise<void> {
    const { error } = await this.db.from('generation_jobs').upsert(toRow(job))
    if (error) throw new Error(`Saving generation job ${job.id} failed: ${error.message}`)
  }

  async countCreatedSince(since: Date): Promise<number> {
    const { count, error } = await this.db
      .from('generation_jobs')
      .select('id', { count: 'exact', head: true })
      .gte('created_at', since.toISOString())
    if (error) throw new Error(`Counting generation jobs failed: ${error.message}`)
    return count ?? 0
  }
}
