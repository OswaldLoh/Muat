import {
  markJobFailed,
  markJobReady,
  newGenerationJob,
  updateJobStep,
  type GenerationJob,
} from '@/domain/generation/generation-job'
import { QuotaExceededError } from '../errors'
import type { AssetGenerator } from '../ports/asset-generator'
import type { FileStorage } from '../ports/file-storage'
import type { GenerationJobRepository } from '../ports/generation-job-repository'
import type { ModelProcessor } from '../ports/model-processor'
import type { ProjectRepository } from '../ports/project-repository'
import { getOwnedProject } from './projects'
import type { Clock, IdGenerator } from '../ports/system'

const DAY_MS = 24 * 60 * 60 * 1000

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

  async execute(input: { projectId?: string | null; ownerId: string; imageUrls: readonly string[] }): Promise<GenerationJob> {
    // Fail before spending Hi3D credits on a missing project. No project: an item made outside any room.
    if (input.projectId) await getOwnedProject(this.projects, input.projectId, input.ownerId)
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

  async execute(input: { jobId: string }): Promise<GenerationJob> {
    const job = await this.jobs.get(input.jobId)
    if (job.status !== 'pending') return job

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

    const { glb, nativeSize } = await this.processor.normalize({ sourceUrl: remote.modelUrl })
    const { url } = await this.storage.upload({
      bucket: 'models',
      path: `${job.id}.glb`,
      bytes: glb,
      contentType: 'model/gltf-binary',
    })
    const ready = markJobReady(job, url, nativeSize, now)
    await this.jobs.save(ready)
    return ready
  }
}
