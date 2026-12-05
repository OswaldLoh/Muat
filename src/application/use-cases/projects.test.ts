import { describe, expect, it } from 'vitest'
import { NotFoundError } from '@/domain/shared/errors'
import type { Project } from '@/domain/project/project'
import type { ProjectRepository } from '../ports/project-repository'
import { CreateProject, DeleteProject, GetProject, ListProjects, SaveProject, ShareProject } from './projects'

class Projects implements ProjectRepository {
  items = new Map<string, Project>()
  async get(id: string) {
    const p = this.items.get(id)
    if (!p) throw new NotFoundError(`Project ${id} not found`)
    return p
  }
  async getByShareToken(token: string) {
    const p = [...this.items.values()].find(x => x.shareToken === token)
    if (!p) throw new NotFoundError('Shared project not found')
    return p
  }
  async list(ownerId: string) {
    return [...this.items.values()].filter(p => p.ownerId === ownerId)
  }
  async save(p: Project) {
    this.items.set(p.id, p)
  }
  async delete(id: string) {
    this.items.delete(id)
  }
}

let n = 0
const ids = { next: () => `id-${++n}` }
const clock = { now: () => new Date('2026-12-05T10:00:00Z') }

describe('projects belong to their owner', () => {
  const setup = async () => {
    const repo = new Projects()
    const mine = await new CreateProject(repo, ids, clock).execute({ ownerId: 'ana', name: 'Mine' })
    await new CreateProject(repo, ids, clock).execute({ ownerId: 'bob', name: 'Bobs' })
    return { repo, mine }
  }

  it('lists only the owner’s projects', async () => {
    const { repo } = await setup()
    expect((await new ListProjects(repo).execute({ ownerId: 'ana' })).map(p => p.name)).toEqual(['Mine'])
    expect(await new ListProjects(repo).execute({ ownerId: 'nobody' })).toEqual([])
  })

  it('treats someone else’s project as missing for every operation', async () => {
    const { repo, mine } = await setup()
    const plan = mine.plan
    await expect(new GetProject(repo).execute({ id: mine.id, ownerId: 'bob' })).rejects.toBeInstanceOf(NotFoundError)
    await expect(new SaveProject(repo, clock).execute({ id: mine.id, ownerId: 'bob', name: 'Hijack', plan })).rejects.toBeInstanceOf(NotFoundError)
    await expect(new ShareProject(repo, ids, clock).execute({ id: mine.id, ownerId: 'bob' })).rejects.toBeInstanceOf(NotFoundError)
    await expect(new DeleteProject(repo).execute({ id: mine.id, ownerId: 'bob' })).rejects.toBeInstanceOf(NotFoundError)
    expect(repo.items.get(mine.id)?.name).toBe('Mine')
  })

  it('lets the owner read, save, share and delete', async () => {
    const { repo, mine } = await setup()
    await new SaveProject(repo, clock).execute({ id: mine.id, ownerId: 'ana', name: 'Renamed', plan: mine.plan })
    expect((await new GetProject(repo).execute({ id: mine.id, ownerId: 'ana' })).name).toBe('Renamed')
    expect((await new ShareProject(repo, ids, clock).execute({ id: mine.id, ownerId: 'ana' })).shareToken).toBeTruthy()
    await new DeleteProject(repo).execute({ id: mine.id, ownerId: 'ana' })
    expect(repo.items.has(mine.id)).toBe(false)
  })

  it('does not let a room without an owner be opened by anyone', async () => {
    const { repo } = await setup()
    repo.items.set('old', { ...(await repo.get([...repo.items.keys()][0])), id: 'old', ownerId: null })
    await expect(new GetProject(repo).execute({ id: 'old', ownerId: 'ana' })).rejects.toBeInstanceOf(NotFoundError)
  })
})
