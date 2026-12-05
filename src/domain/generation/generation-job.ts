import type { Dimensions } from '../shared/dimensions'
import { InvalidStateError, ValidationError } from '../shared/errors'

/** One Hi3D image-to-3D request and its lifecycle: pending → ready | failed. */
export type GenerationJob = Readonly<
  {
    id: string
    /** The room the item was generated for; null for an item made outside any room (Add furniture). */
    projectId: string | null
    /** The user who asked for it (Hi3D credits are spent per request). */
    ownerId?: string | null
    externalJobId: string
    imageUrls: readonly string[]
    createdAt: Date
    updatedAt: Date
  } & (
    | { status: 'pending'; step: string | null }
    | { status: 'ready'; modelUrl: string; nativeSize: Dimensions }
    | { status: 'failed'; reason: string }
  )
>

export function newGenerationJob(input: {
  id: string
  projectId: string | null
  ownerId?: string | null
  externalJobId: string
  imageUrls: readonly string[]
  now: Date
}): GenerationJob {
  if (input.imageUrls.length === 0) throw new ValidationError('A generation job needs at least one image')
  return {
    id: input.id,
    projectId: input.projectId,
    ownerId: input.ownerId ?? null,
    externalJobId: input.externalJobId,
    imageUrls: input.imageUrls,
    createdAt: input.now,
    updatedAt: input.now,
    status: 'pending',
    step: null,
  }
}

function assertPending(job: GenerationJob) {
  if (job.status !== 'pending') throw new InvalidStateError(`Generation job ${job.id} is already ${job.status}`)
}

const base = (job: GenerationJob, now: Date) => ({
  id: job.id,
  projectId: job.projectId,
  ownerId: job.ownerId ?? null,
  externalJobId: job.externalJobId,
  imageUrls: job.imageUrls,
  createdAt: job.createdAt,
  updatedAt: now,
})

export function updateJobStep(job: GenerationJob, step: string, now: Date): GenerationJob {
  assertPending(job)
  return { ...base(job, now), status: 'pending', step }
}

/**
 * `nativeSize` is the generated model's own bounding box; the editor stretches it to the
 * furniture's real dimensions.
 */
export function markJobReady(job: GenerationJob, modelUrl: string, nativeSize: Dimensions, now: Date): GenerationJob {
  assertPending(job)
  return { ...base(job, now), status: 'ready', modelUrl, nativeSize }
}

export function markJobFailed(job: GenerationJob, reason: string, now: Date): GenerationJob {
  assertPending(job)
  return { ...base(job, now), status: 'failed', reason }
}
