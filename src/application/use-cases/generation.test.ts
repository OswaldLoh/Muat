import { beforeEach, describe, expect, it } from 'vitest'
import type { AssetGenerationStatus, AssetGenerator } from '../ports/asset-generator'
import type { FileStorage } from '../ports/file-storage'
import type { GenerationJobRepository } from '../ports/generation-job-repository'
import type { ModelProcessor } from '../ports/model-processor'
import type { ProjectRepository } from '../ports/project-repository'
import type { GenerationJob } from '@/domain/generation/generation-job'
import { newProject, type Project } from '@/domain/project/project'
import { NotFoundError } from '@/domain/shared/errors'
import { QuotaExceededError } from '../errors'
import { FINISHING_STEP, FINISH_LOCK_MS, RETRY_STEP, RequestFurnitureGeneration, SyncGenerationJob } from './generation'
import { ServiceUnavailableError } from '../errors'

const actor = { id: 'user-1', role: 'user' as const }

const clock = { now: () => new Date('2026-12-05T08:00:00Z') }
let counter = 0
const ids = { next: () => `id-${++counter}` }

class InMemoryProjects implements ProjectRepository {
  items = new Map<string, Project>()
  async get(id: string) {
    const p = this.items.get(id)
    if (!p) throw new NotFoundError(`Project ${id} not found`)
    return p
  }
  async getByShareToken(): Promise<Project> {
    throw new Error('not used')
  }
  async list() {
    return [...this.items.values()]
  }
  async delete(id: string) {
    this.items.delete(id)
  }
  async save(p: Project) {
    this.items.set(p.id, p)
  }
}

class InMemoryJobs implements GenerationJobRepository {
  items = new Map<string, GenerationJob>()
  async get(id: string) {
    const j = this.items.get(id)
    if (!j) throw new NotFoundError(`Job ${id} not found`)
    return j
  }
  async save(j: GenerationJob) {
    this.items.set(j.id, j)
  }
  async countCreatedSince(since: Date) {
    return [...this.items.values()].filter(j => j.createdAt >= since).length
  }
}

class ScriptedGenerator implements AssetGenerator {
  started = 0
  next: AssetGenerationStatus = { state: 'pending', step: null }
  async start() {
    this.started++
    return { externalJobId: 'hi3d-1' }
  }
  async status() {
    return this.next
  }
}

const normalized = { glb: new Uint8Array([1, 2, 3]), nativeSize: { w: 2, d: 1, h: 0.8 } }
const processor: ModelProcessor = {
  normalize: async () => normalized,
  normalizeBytes: async () => normalized,
}
const storage: FileStorage = {
  upload: async ({ bucket, path }) => ({ url: `https://storage/${bucket}/${path}` }),
  read: async () => ({ bytes: new Uint8Array(), contentType: 'image/png' }),
  createUploadTarget: async () => {
    throw new Error('not used')
  },
  readObject: async () => {
    throw new Error('not used')
  },
  remove: async () => {},
}

describe('furniture generation use cases', () => {
  let projects: InMemoryProjects
  let jobs: InMemoryJobs
  let generator: ScriptedGenerator

  beforeEach(async () => {
    projects = new InMemoryProjects()
    jobs = new InMemoryJobs()
    generator = new ScriptedGenerator()
    await projects.save(newProject({ id: 'p1', name: 'Living room', now: clock.now(), ownerId: actor.id }))
  })

  const request = (dailyLimit = 20) => new RequestFurnitureGeneration(projects, generator, jobs, ids, clock, dailyLimit)
  const sync = () => new SyncGenerationJob(generator, processor, storage, jobs, clock)

  it('does not spend Hi3D credits for a missing project', async () => {
    await expect(request().execute({ actor, projectId: 'missing', imageUrls: ['https://a/i.jpg'] })).rejects.toThrow(NotFoundError)
    expect(generator.started).toBe(0)
  })

  it('stops starting Hi3D jobs once the daily limit is reached', async () => {
    await request(2).execute({ actor, projectId: 'p1', imageUrls: ['https://a/1.jpg'] })
    await request(2).execute({ actor, projectId: 'p1', imageUrls: ['https://a/2.jpg'] })
    await expect(request(2).execute({ actor, projectId: 'p1', imageUrls: ['https://a/3.jpg'] })).rejects.toThrow(QuotaExceededError)
    expect(generator.started).toBe(2)
  })

  it('does not count jobs older than 24 hours toward the limit', async () => {
    const old = new Date(clock.now().getTime() - 25 * 60 * 60 * 1000)
    await jobs.save({ id: 'old', projectId: 'p1', externalJobId: 'x', imageUrls: [], status: 'pending', step: null, createdAt: old, updatedAt: old })
    await request(1).execute({ actor, projectId: 'p1', imageUrls: ['https://a/1.jpg'] })
    expect(generator.started).toBe(1)
  })

  it('records progress, then stores the normalised model when Hi3D is done', async () => {
    const job = await request().execute({ actor, projectId: 'p1', imageUrls: ['https://a/i.jpg'] })

    generator.next = { state: 'pending', step: 'Building shape' }
    expect(await sync().execute({ actor, jobId: job.id })).toMatchObject({ status: 'pending', step: 'Building shape' })

    generator.next = { state: 'ready', modelUrl: 'https://hi3d/raw.glb' }
    expect(await sync().execute({ actor, jobId: job.id })).toMatchObject({
      status: 'ready',
      modelUrl: `https://storage/models/${job.id}.glb`,
      nativeSize: { w: 2, d: 1, h: 0.8 },
    })
  })

  it('marks the job failed when Hi3D fails, and stops polling afterwards', async () => {
    const job = await request().execute({ actor, projectId: 'p1', imageUrls: ['https://a/i.jpg'] })
    generator.next = { state: 'failed', reason: 'Image too blurry' }
    expect(await sync().execute({ actor, jobId: job.id })).toMatchObject({ status: 'failed', reason: 'Image too blurry' })
    generator.next = { state: 'ready', modelUrl: 'https://hi3d/raw.glb' }
    expect((await sync().execute({ actor, jobId: job.id })).status).toBe('failed')
  })

  it('lets only one poll finish a job: others wait instead of downloading the model again', async () => {
    const job = await request().execute({ actor, projectId: null, imageUrls: ['https://a/i.jpg'] })
    generator.next = { state: 'ready', modelUrl: 'https://hi3d/raw.glb' }
    let calls = 0
    let release: () => void = () => {}
    const slow: ModelProcessor = {
      normalize: () => {
        calls++
        return new Promise(resolve => (release = () => resolve(normalized)))
      },
      normalizeBytes: async () => normalized,
    }
    const first = new SyncGenerationJob(generator, slow, storage, jobs, clock).execute({ actor, jobId: job.id })
    await new Promise(r => setTimeout(r, 0))

    const second = await new SyncGenerationJob(generator, slow, storage, jobs, clock).execute({ actor, jobId: job.id })
    expect(second).toMatchObject({ status: 'pending', step: FINISHING_STEP })

    release()
    expect(await first).toMatchObject({ status: 'ready' })
    expect(calls).toBe(1)
  })

  it('takes over a finish that never completed once the lock has expired', async () => {
    const job = await request().execute({ actor, projectId: null, imageUrls: ['https://a/i.jpg'] })
    await jobs.save({ ...job, status: 'pending', step: FINISHING_STEP, updatedAt: clock.now() })
    generator.next = { state: 'ready', modelUrl: 'https://hi3d/raw.glb' }
    const later = { now: () => new Date(clock.now().getTime() + FINISH_LOCK_MS + 1) }
    expect(await new SyncGenerationJob(generator, processor, storage, jobs, later).execute({ actor, jobId: job.id })).toMatchObject({ status: 'ready' })
  })

  it('answers 503 and frees the job when saving the model fails, so the next poll retries', async () => {
    const job = await request().execute({ actor, projectId: null, imageUrls: ['https://a/i.jpg'] })
    generator.next = { state: 'ready', modelUrl: 'https://hi3d/raw.glb' }
    const broken: ModelProcessor = {
      normalize: async () => {
        throw new TypeError('fetch failed')
      },
      normalizeBytes: async () => normalized,
    }
    await expect(new SyncGenerationJob(generator, broken, storage, jobs, clock).execute({ actor, jobId: job.id })).rejects.toThrow(ServiceUnavailableError)
    expect(await jobs.get(job.id)).toMatchObject({ status: 'pending', step: RETRY_STEP })

    expect(await sync().execute({ actor, jobId: job.id })).toMatchObject({ status: 'ready' })
  })
})
