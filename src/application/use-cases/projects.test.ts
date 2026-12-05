import { describe, expect, it } from 'vitest'
import { newProject, type Project } from '@/domain/project/project'
import { emptyPlan } from '@/domain/plan/plan-operations'
import { NotFoundError } from '@/domain/shared/errors'
import type { ProjectRepository } from '../ports/project-repository'
import { CreateProject, DeleteProject, GetProject, ListProjects, SaveProject, ShareProject } from './projects'

class MemoryProjects implements ProjectRepository {
  items = new Map<string, Project>()
  async get(id: string) {
    const p = this.items.get(id)
    if (!p) throw new NotFoundError('missing')
    return p
  }
  async getByShareToken(): Promise<Project> {
    throw new Error('not used')
  }
  async list(ownerId: string) {
    return [...this.items.values()].filter(p => p.ownerId === ownerId && !p.isPreset)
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
const clock = { now: () => new Date('2026-12-06T10:00:00Z') }
const siti = { id: 'siti', role: 'user' as const }
const ali = { id: 'ali', role: 'user' as const }
const admin = { id: 'boss', role: 'admin' as const }

describe('rooms belong to the user who made them', () => {
  it("lists only the user's own rooms, and hides other people's as if they did not exist", async () => {
    const repo = new MemoryProjects()
    const mine = await new CreateProject(repo, ids, clock).execute({ actor: siti, name: 'My room' })
    await new CreateProject(repo, ids, clock).execute({ actor: ali, name: "Ali's room" })
    expect(mine.ownerId).toBe('siti')
    expect((await new ListProjects(repo).execute({ actor: siti })).map(p => p.name)).toEqual(['My room'])

    await expect(new GetProject(repo).execute({ actor: ali, id: mine.id })).rejects.toThrow(NotFoundError)
    await expect(new SaveProject(repo, clock).execute({ actor: ali, id: mine.id, name: 'Taken', plan: emptyPlan() })).rejects.toThrow(NotFoundError)
    await expect(new ShareProject(repo, ids, clock).execute({ actor: ali, id: mine.id })).rejects.toThrow(NotFoundError)
    await expect(new DeleteProject(repo).execute({ actor: ali, id: mine.id })).rejects.toThrow(NotFoundError)
    expect(repo.items.get(mine.id)!.name).toBe('My room')

    await new SaveProject(repo, clock).execute({ actor: siti, id: mine.id, name: 'Renamed', plan: emptyPlan() })
    expect((await new GetProject(repo).execute({ actor: siti, id: mine.id })).name).toBe('Renamed')
  })

  it('lets administrators open shared presets, but not other users', async () => {
    const repo = new MemoryProjects()
    await repo.save({ ...newProject({ id: 'preset-1', name: 'Starter', now: clock.now() }), isPreset: true })
    expect((await new GetProject(repo).execute({ actor: admin, id: 'preset-1' })).name).toBe('Starter')
    await expect(new GetProject(repo).execute({ actor: siti, id: 'preset-1' })).rejects.toThrow(NotFoundError)
  })
})
