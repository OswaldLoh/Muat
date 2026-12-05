import {
  markJobFailed,
  markJobReady,
  newGenerationJob,
  updateJobStep,
  type GenerationJob,
} from '@/domain/generation/generation-job'
import { QuotaExceededError, ServiceUnavailableError } from '../errors'
import type { AssetGenerator } from '../ports/asset-generator'
import type { FileStorage } from '../ports/file-storage'
import type { GenerationJobRepository } from '../ports/generation-job-repository'
import type { ModelProcessor } from '../ports/model-processor'
import type { ProjectRepository } from '../ports/project-repository'
import type { Clock, IdGenerator } from '../ports/system'
import { assertOwns } from '@/domain/user/access'
import type { Actor } from '@/domain/user/user'

const DAY_MS = 24 * 60 * 60 * 1000

/** Shown while one request downloads, processes and stores the finished model. */
export const FINISHING_STEP = 'Saving your 3D model'
/** Shown after a failed finish, so the next poll tries again. */
export const RETRY_STEP = 'Fetching the 3D model again'
/**
 * How long one request may hold the finish. Longer than the route's maxDuration (120 s), so a
 * second poll never starts the same 30 MB download while the first is still working; a request
 * that died without saving is retried after this.
 */
export const FINISH_LOCK_MS = 150_000

/**
 * Starts a Hi3D image-to-3D job for a project. Each job spends paid Hi3D credits, so at most
 * `dailyLimit` jobs may start in any rolling 24 hours.
 */
export class RequestFurnitureGeneration {
  constructor(
    private readonly projects: ProjectRepository,
    private readonly generator: AssetGenerator,
    private readonly jobs: GenerationJobRepository,
    private readonly ids: IdGenerator,
    private readonly clock: Clock,
    private readonly dailyLimit: number,
  ) {}

  async execute(input: { actor: Actor; projectId?: string | null; imageUrls: readonly string[] }): Promise<GenerationJob> {
    // Fail before spending Hi3D credits on a missing (or someone else's) project. No project: an item made outside any room.
    if (input.projectId) assertOwns(await this.projects.get(input.projectId), input.actor, "We couldn't find this room")
    const recent = await this.jobs.countCreatedSince(new Date(this.clock.now().getTime() - DAY_MS))
    if (recent >= this.dailyLimit) {
      throw new QuotaExceededError(
        `The daily limit of ${this.dailyLimit} 3D generations is reached. Try again tomorrow, or upload a GLB instead.`,
      )
    }
    const { externalJobId } = await this.generator.start({ imageUrls: input.imageUrls })
    const job = newGenerationJob({
      id: this.ids.next(),
      projectId: input.projectId ?? null,
      ownerId: input.actor.id,
      externalJobId,
      imageUrls: input.imageUrls,
      now: this.clock.now(),
    })
    await this.jobs.save(job)
    return job
  }
}

/**
 * Called when the client polls a job. While Hi3D is still working it records the current step;
 * once Hi3D is done it normalises the model, stores it and marks the job ready.
 */
export class SyncGenerationJob {
  constructor(
    private readonly generator: AssetGenerator,
    private readonly processor: ModelProcessor,
    private readonly storage: FileStorage,
    private readonly jobs: GenerationJobRepository,
    private readonly clock: Clock,
  ) {}

  async execute(input: { actor: Actor; jobId: string }): Promise<GenerationJob> {
    const job = await this.jobs.get(input.jobId)
    assertOwns(job, input.actor, 'Generation job not found')
    if (job.status !== 'pending') return job
    // Another request is already finishing this job: polls run every few seconds, and each would
    // otherwise download and process the whole model again, in parallel.
    if (job.step === FINISHING_STEP && this.clock.now().getTime() - job.updatedAt.getTime() < FINISH_LOCK_MS) return job

    const remote = await this.generator.status(job.externalJobId)
    const now = this.clock.now()

    if (remote.state === 'pending') {
      if (remote.step === null || remote.step === job.step) return job
      const updated = updateJobStep(job, remote.step, now)
      await this.jobs.save(updated)
      return updated
    }

    if (remote.state === 'failed') {
      const failed = markJobFailed(job, remote.reason, now)
      await this.jobs.save(failed)
      return failed
    }

    const finishing = updateJobStep(job, FINISHING_STEP, now)
    await this.jobs.save(finishing)
    try {
      const { glb, nativeSize } = await this.processor.normalize({ sourceUrl: remote.modelUrl })
      const { url } = await this.storage.upload({
        bucket: 'models',
        path: `${job.id}.glb`,
        bytes: glb,
        contentType: 'model/gltf-binary',
      })
      const ready = markJobReady(finishing, url, nativeSize, this.clock.now())
      await this.jobs.save(ready)
      return ready
    } catch (error) {
      // Hi3D's model is still there: free the job so the next poll tries again, and answer 503
      // (try again later) instead of a 500.
      await this.jobs.save(updateJobStep(finishing, RETRY_STEP, this.clock.now())).catch(() => undefined)
      console.error(`Finishing generation job ${job.id} failed`, error)
      throw new ServiceUnavailableError('Hi3D finished, but saving the 3D model failed. Trying again…')
    }
  }
}
