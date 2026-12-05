import 'server-only'
import { mkdir, readdir, readFile, rm, writeFile } from 'node:fs/promises'
import path from 'node:path'
import type { FileStorage, StorageBucket, StoredFile, UploadTarget } from '@/application/ports/file-storage'
import type { FurnitureLibrary } from '@/application/ports/furniture-library'
import type { ConceptRepository } from '@/application/ports/concept-repository'
import type { GenerationJobRepository } from '@/application/ports/generation-job-repository'
import type { ModelThumbnailRepository } from '@/application/ports/model-thumbnail-repository'
import type { PresetProjectRepository, ProjectRepository } from '@/application/ports/project-repository'
import { EmailTakenError, type UserRepository } from '@/application/ports/user-repository'
import type { User } from '@/domain/user/user'
import type { LibraryItem } from '@/domain/furniture/library-item'
import type { Concept } from '@/domain/generation/concept'
import type { GenerationJob } from '@/domain/generation/generation-job'
import type { Project } from '@/domain/project/project'
import { NotFoundError, ValidationError } from '@/domain/shared/errors'

/**
 * Development fallback used when Supabase is not configured: everything lives under `.data/`
 * in the project folder. Not for production (serverless hosts have no persistent disk).
 */
// The desktop app sets MUAT_DATA_DIR to the per-user app-data folder; a packaged app cannot write next to its code.
export const LOCAL_DATA_DIR = process.env.MUAT_DATA_DIR?.trim() || path.join(process.cwd(), '.data')

/** URL prefix served by `src/app/api/files/[...path]/route.ts`. */
export const LOCAL_FILES_PREFIX = '/api/files/'

const safeId = (id: string) => {
  if (!/^[A-Za-z0-9._-]{1,100}$/.test(id) || id.includes('..')) throw new NotFoundError(`Unknown id ${id}`)
  return id
}

async function readJson<T>(file: string): Promise<T | null> {
  try {
    return JSON.parse(await readFile(file, 'utf8')) as T
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return null
    throw error
  }
}

async function writeJson(file: string, value: unknown) {
  await mkdir(path.dirname(file), { recursive: true })
  await writeFile(file, JSON.stringify(value, null, 2))
}

async function listJson<T>(dir: string): Promise<T[]> {
  let names: string[]
  try {
    names = await readdir(dir)
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return []
    throw error
  }
  const items = await Promise.all(names.filter(n => n.endsWith('.json')).map(n => readJson<T>(path.join(dir, n))))
  return items.filter((x): x is Awaited<T> => x !== null) as T[]
}

type StoredProject = Omit<Project, 'createdAt' | 'updatedAt' | 'publishedAt'> & { createdAt: string; updatedAt: string; publishedAt?: string | null }

const fromStoredProject = (p: StoredProject): Project => ({
  ...p,
  kind: p.kind ?? 'room',
  ownerId: p.ownerId ?? null,
  publishedAt: p.publishedAt ? new Date(p.publishedAt) : null,
  createdAt: new Date(p.createdAt),
  updatedAt: new Date(p.updatedAt),
})

export class LocalProjectRepository implements ProjectRepository {
  private readonly dir = path.join(LOCAL_DATA_DIR, 'projects')

  async get(id: string): Promise<Project> {
    const stored = await readJson<StoredProject>(path.join(this.dir, `${safeId(id)}.json`))
    if (!stored) throw new NotFoundError(`Project ${id} not found`)
    return fromStoredProject(stored)
  }

  async getByShareToken(token: string): Promise<Project> {
    const match = (await listJson<StoredProject>(this.dir)).find(p => p.shareToken === token)
    if (!match) throw new NotFoundError('Shared project not found')
    return fromStoredProject(match)
  }

  async list(ownerId: string): Promise<Project[]> {
    // Preset rooms/houses live in the Suggested catalogue and have their own listing.
    return (await listJson<StoredProject>(this.dir))
      .map(fromStoredProject)
      .filter(p => !p.isPreset && p.ownerId === ownerId)
      .sort((a, b) => b.updatedAt.getTime() - a.updatedAt.getTime())
  }

  async delete(id: string): Promise<void> {
    await this.get(id)
    await rm(path.join(this.dir, `${safeId(id)}.json`))
  }

  async save(project: Project): Promise<void> {
    if ((await readJson<StoredProject>(path.join(this.dir, `${safeId(project.id)}.json`)))?.isPreset) {
      throw new ValidationError(`Cannot overwrite preset project ${project.id}`)
    }
    await writeJson(path.join(this.dir, `${safeId(project.id)}.json`), {
      ...project,
      createdAt: project.createdAt.toISOString(),
      updatedAt: project.updatedAt.toISOString(),
    })
  }
}

/** Development fallback for preset projects: shares the `.data/projects` folder with user projects. */
export class LocalPresetProjectRepository implements PresetProjectRepository {
  private readonly dir = path.join(LOCAL_DATA_DIR, 'projects')

  private async all(): Promise<Project[]> {
    return (await listJson<StoredProject>(this.dir))
      .map(fromStoredProject)
      .filter(p => p.isPreset)
      .sort((a, b) => b.updatedAt.getTime() - a.updatedAt.getTime())
  }

  async list(kind: 'room' | 'house'): Promise<Project[]> {
    return (await this.all()).filter(p => p.kind === kind)
  }

  async listAll(): Promise<Project[]> {
    return (await this.all()).filter(p => p.publishedAt)
  }

  async save(project: Project): Promise<void> {
    const file = path.join(this.dir, `${safeId(project.id)}.json`)
    // Once published a preset stays published; a draft save never un-publishes it.
    const previous = await readJson<StoredProject>(file)
    await writeJson(file, {
      ...project,
      isPreset: true,
      publishedAt: project.publishedAt?.toISOString() ?? previous?.publishedAt ?? null,
      createdAt: project.createdAt.toISOString(),
      updatedAt: project.updatedAt.toISOString(),
    })
  }

  async setPublished(id: string, publishedAt: Date | null): Promise<void> {
    const file = path.join(this.dir, `${safeId(id)}.json`)
    const stored = await readJson<StoredProject>(file)
    if (!stored?.isPreset) throw new NotFoundError(`Preset ${id} not found`)
    await writeJson(file, { ...stored, publishedAt: publishedAt?.toISOString() ?? null })
  }

  async delete(id: string): Promise<void> {
    const file = path.join(this.dir, `${safeId(id)}.json`)
    const stored = await readJson<StoredProject>(file)
    if (!stored?.isPreset) throw new NotFoundError(`Preset ${id} not found`)
    await rm(file)
  }
}


/** Development library: every item placed in any local project, one entry per library id. */
type StoredLibraryItem = Omit<LibraryItem, 'createdAt'> & { createdAt: string; ownerId?: string }

export class LocalFurnitureLibrary implements FurnitureLibrary {
  /** Items saved from Add furniture before they are placed in any room. */
  private readonly dir = path.join(LOCAL_DATA_DIR, 'library')

  constructor(private readonly projects: LocalProjectRepository) {}

  async add(item: LibraryItem, ownerId: string): Promise<void> {
    await writeJson(path.join(this.dir, `${safeId(item.id)}.json`), { ...item, ownerId, createdAt: item.createdAt.toISOString() })
  }

  async list(ownerId: string): Promise<LibraryItem[]> {
    const items = new Map<string, LibraryItem>()
    for (const p of await this.projects.list(ownerId)) {
      for (const f of p.plan.furniture) {
        const id = f.itemId || f.id
        if (items.has(id)) continue
        items.set(id, {
          id,
          name: f.name,
          dims: f.dims,
          modelUrl: f.modelUrl,
          sourceImageUrl: f.sourceImageUrl,
          sellerUrl: f.sellerUrl,
          category: f.category ?? null,
          remark: f.remark ?? null,
          priceRM: f.priceRM,
          generationJobId: f.generationJobId,
          usedIn: p.name,
          usedAt: { projectId: p.id, furnitureId: f.id },
          createdAt: p.updatedAt,
        })
      }
    }
    for (const stored of await listJson<StoredLibraryItem>(this.dir)) {
      if (stored.ownerId === ownerId && !items.has(stored.id)) items.set(stored.id, { ...stored, createdAt: new Date(stored.createdAt) })
    }
    return [...items.values()].sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())
  }
}

type StoredUser = Omit<User, 'createdAt'> & { createdAt: string }

/** Development / desktop accounts: one JSON file per user under `.data/users/`. */
export class LocalUserRepository implements UserRepository {
  private readonly dir = path.join(LOCAL_DATA_DIR, 'users')
  /** Serialises sign-ups so two at once cannot both take the same email. */
  private queue: Promise<unknown> = Promise.resolve()

  private async all(): Promise<User[]> {
    return (await listJson<StoredUser>(this.dir)).map(u => ({ ...u, createdAt: new Date(u.createdAt) }))
  }

  async findByEmail(email: string): Promise<User | null> {
    return (await this.all()).find(u => u.email === email) ?? null
  }

  async findById(id: string): Promise<User | null> {
    const stored = await readJson<StoredUser>(path.join(this.dir, `${safeId(id)}.json`))
    return stored ? { ...stored, createdAt: new Date(stored.createdAt) } : null
  }

  create(user: User): Promise<void> {
    const run = async () => {
      if (await this.findByEmail(user.email)) throw new EmailTakenError()
      await writeJson(path.join(this.dir, `${safeId(user.id)}.json`), { ...user, createdAt: user.createdAt.toISOString() })
    }
    const result = this.queue.then(run, run)
    this.queue = result.catch(() => {})
    return result
  }
}

type StoredJob = Omit<GenerationJob, 'createdAt' | 'updatedAt'> & { createdAt: string; updatedAt: string }

export class LocalGenerationJobRepository implements GenerationJobRepository {
  private readonly dir = path.join(LOCAL_DATA_DIR, 'jobs')

  async get(id: string): Promise<GenerationJob> {
    const stored = await readJson<StoredJob>(path.join(this.dir, `${safeId(id)}.json`))
    if (!stored) throw new NotFoundError(`Generation job ${id} not found`)
    return { ...stored, createdAt: new Date(stored.createdAt), updatedAt: new Date(stored.updatedAt) } as GenerationJob
  }

  async save(job: GenerationJob): Promise<void> {
    await writeJson(path.join(this.dir, `${safeId(job.id)}.json`), {
      ...job,
      createdAt: job.createdAt.toISOString(),
      updatedAt: job.updatedAt.toISOString(),
    })
  }

  async countCreatedSince(since: Date): Promise<number> {
    let names: string[]
    try {
      names = await readdir(this.dir)
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === 'ENOENT') return 0
      throw error
    }
    let count = 0
    for (const name of names.filter(n => n.endsWith('.json'))) {
      const stored = await readJson<StoredJob>(path.join(this.dir, name))
      if (stored && new Date(stored.createdAt) >= since) count++
    }
    return count
  }
}

export class LocalConceptRepository implements ConceptRepository {
  private readonly dir = path.join(LOCAL_DATA_DIR, 'concepts')

  async save(concept: Concept): Promise<void> {
    await writeJson(path.join(this.dir, `${safeId(concept.id)}.json`), { ...concept, createdAt: concept.createdAt.toISOString() })
  }

  async countCreatedSince(since: Date): Promise<number> {
    let names: string[]
    try {
      names = await readdir(this.dir)
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === 'ENOENT') return 0
      throw error
    }
    let count = 0
    for (const name of names.filter(n => n.endsWith('.json'))) {
      const stored = await readJson<{ createdAt: string }>(path.join(this.dir, name))
      if (stored && new Date(stored.createdAt) >= since) count++
    }
    return count
  }
}

/** Development store for model snapshots: one JSON map of key to image URL. */
export class LocalModelThumbnailRepository implements ModelThumbnailRepository {
  private readonly file = path.join(LOCAL_DATA_DIR, 'model-thumbnails.json')

  async find(keys: readonly string[]): Promise<Record<string, string>> {
    const all = (await readJson<Record<string, string>>(this.file)) ?? {}
    return Object.fromEntries(keys.filter(k => all[k]).map(k => [k, all[k]]))
  }

  async saveIfAbsent(key: string, imageUrl: string): Promise<string> {
    const all = (await readJson<Record<string, string>>(this.file)) ?? {}
    if (all[key]) return all[key]
    all[key] = imageUrl
    await writeJson(this.file, all)
    return imageUrl
  }
}

const buckets: readonly StorageBucket[] = ['uploads', 'models']

const contentTypes: Record<string, string> = {
  jpg: 'image/jpeg',
  png: 'image/png',
  webp: 'image/webp',
  glb: 'model/gltf-binary',
}

type PendingUpload = { contentType: string; maxBytes: number }

/**
 * Upload targets handed out and not used yet, keyed `bucket/path`. Kept on globalThis because
 * route handlers in `next dev` may each load their own copy of this module.
 */
const pendingUploads: Map<string, PendingUpload> = ((globalThis as { __muatPendingUploads?: Map<string, PendingUpload> })
  .__muatPendingUploads ??= new Map())

export class LocalFileStorage implements FileStorage {
  private readonly dir = path.join(LOCAL_DATA_DIR, 'files')

  /** Points the browser at the PUT handler of the file-serving route, for this one path only. */
  async createUploadTarget(input: { bucket: StorageBucket; path: string; contentType: string; maxBytes: number }) {
    this.resolve(input.bucket, input.path)
    pendingUploads.set(`${input.bucket}/${input.path}`, { contentType: input.contentType, maxBytes: input.maxBytes })
    const url = `${LOCAL_FILES_PREFIX}${input.bucket}/${input.path}`
    const upload: UploadTarget = { url, headers: { 'Content-Type': input.contentType } }
    return { upload, url }
  }

  /** Used by the file-serving route's PUT: accepts only a target handed out by createUploadTarget. */
  async receiveUpload(bucket: string, name: string, contentType: string, bytes: Uint8Array) {
    const key = `${bucket}/${name}`
    const pending = pendingUploads.get(key)
    if (!pending) throw new NotFoundError('No upload was prepared for this file')
    if (contentType.split(';')[0].trim() !== pending.contentType) throw new ValidationError(`Expected ${pending.contentType}`)
    if (bytes.byteLength > pending.maxBytes) throw new ValidationError('File is too large')
    pendingUploads.delete(key)
    await this.upload({ bucket: bucket as StorageBucket, path: name, bytes, contentType })
  }

  owns(url: string): boolean {
    return url.startsWith(LOCAL_FILES_PREFIX)
  }

  async readObject(input: { bucket: StorageBucket; path: string }): Promise<StoredFile> {
    return this.readFile(input.bucket, input.path)
  }

  async remove(input: { bucket: StorageBucket; path: string }) {
    await rm(this.resolve(input.bucket, input.path), { force: true })
  }

  async upload(input: { bucket: StorageBucket; path: string; bytes: Uint8Array; contentType: string }) {
    const file = this.resolve(input.bucket, input.path)
    await mkdir(path.dirname(file), { recursive: true })
    await writeFile(file, input.bytes)
    return { url: `${LOCAL_FILES_PREFIX}${input.bucket}/${input.path}` }
  }

  async read(url: string): Promise<StoredFile> {
    const pathname = url.startsWith('http') ? new URL(url).pathname : url
    if (!pathname.startsWith(LOCAL_FILES_PREFIX)) throw new ValidationError('That file was not uploaded to Muat')
    const [bucket, ...rest] = pathname.slice(LOCAL_FILES_PREFIX.length).split('/')
    return this.readFile(bucket, rest.join('/'))
  }

  /** Used by the file-serving route. */
  async readFile(bucket: string, name: string): Promise<StoredFile> {
    const file = this.resolve(bucket, name)
    try {
      const bytes = new Uint8Array(await readFile(file))
      const ext = name.split('.').pop() ?? ''
      return { bytes, contentType: contentTypes[ext] ?? 'application/octet-stream' }
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === 'ENOENT') throw new NotFoundError('File not found')
      throw error
    }
  }

  private resolve(bucket: string, name: string): string {
    if (!buckets.includes(bucket as StorageBucket)) throw new NotFoundError('Unknown bucket')
    // One folder level at most (e.g. incoming/<id>.glb); each part must be a safe name.
    const parts = name.split('/')
    if (parts.length > 2) throw new NotFoundError(`Unknown file ${name}`)
    return path.join(this.dir, bucket, ...parts.map(safeId))
  }
}
