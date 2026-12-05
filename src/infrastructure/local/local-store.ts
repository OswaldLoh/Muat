import 'server-only'
import { mkdir, readdir, readFile, rm, writeFile } from 'node:fs/promises'
import path from 'node:path'
import type { FileStorage, StorageBucket, StoredFile } from '@/application/ports/file-storage'
import type { FurnitureLibraryRepository } from '@/application/ports/furniture-library-repository'
import type { GenerationJobRepository } from '@/application/ports/generation-job-repository'
import type { ProjectRepository } from '@/application/ports/project-repository'
import type { GenerationJob } from '@/domain/generation/generation-job'
import type { LibraryItem } from '@/domain/library/library-item'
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

type StoredProject = Omit<Project, 'createdAt' | 'updatedAt'> & { createdAt: string; updatedAt: string }

const fromStoredProject = (p: StoredProject): Project => ({
  ...p,
  kind: p.kind ?? 'room',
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

  async list(): Promise<Project[]> {
    return (await listJson<StoredProject>(this.dir))
      .map(fromStoredProject)
      .sort((a, b) => b.updatedAt.getTime() - a.updatedAt.getTime())
  }

  async delete(id: string): Promise<void> {
    await this.get(id)
    await rm(path.join(this.dir, `${safeId(id)}.json`))
  }

  async save(project: Project): Promise<void> {
    await writeJson(path.join(this.dir, `${safeId(project.id)}.json`), {
      ...project,
      createdAt: project.createdAt.toISOString(),
      updatedAt: project.updatedAt.toISOString(),
    })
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

const buckets: readonly StorageBucket[] = ['uploads', 'models']

const contentTypes: Record<string, string> = {
  jpg: 'image/jpeg',
  png: 'image/png',
  webp: 'image/webp',
  glb: 'model/gltf-binary',
}

export class LocalFileStorage implements FileStorage {
  private readonly dir = path.join(LOCAL_DATA_DIR, 'files')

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
    return path.join(this.dir, bucket, safeId(name))
  }
}

type StoredLibraryItem = Omit<LibraryItem, 'createdAt' | 'updatedAt'> & { createdAt: string; updatedAt: string }

const fromStoredLibraryItem = (i: StoredLibraryItem): LibraryItem => ({
  ...i,
  createdAt: new Date(i.createdAt),
  updatedAt: new Date(i.updatedAt),
})

export class LocalFurnitureLibraryRepository implements FurnitureLibraryRepository {
  private readonly dir = path.join(LOCAL_DATA_DIR, 'library')

  async list(): Promise<LibraryItem[]> {
    return (await listJson<StoredLibraryItem>(this.dir))
      .map(fromStoredLibraryItem)
      .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())
  }

  async find(id: string): Promise<LibraryItem | null> {
    const stored = await readJson<StoredLibraryItem>(path.join(this.dir, `${safeId(id)}.json`))
    return stored ? fromStoredLibraryItem(stored) : null
  }

  async save(item: LibraryItem): Promise<void> {
    await writeJson(path.join(this.dir, `${safeId(item.id)}.json`), {
      ...item,
      createdAt: item.createdAt.toISOString(),
      updatedAt: item.updatedAt.toISOString(),
    })
  }

  async delete(id: string): Promise<void> {
    if (!(await this.find(id))) throw new NotFoundError(`Library item ${id} not found`)
    await rm(path.join(this.dir, `${safeId(id)}.json`))
  }
}
