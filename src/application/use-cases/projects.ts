import type { Plan } from '@/domain/plan/plan'
import { NotFoundError } from '@/domain/shared/errors'
import { assertValidPlan } from '@/domain/plan/plan-operations'
import { newProject, renameProject, replacePlan, shareProject, type Project, type ProjectKind } from '@/domain/project/project'
import type { ProjectRepository } from '../ports/project-repository'
import type { Clock, IdGenerator } from '../ports/system'

/** Loads a project only for its owner. Someone else's project looks exactly like a missing one. */
export async function getOwnedProject(projects: ProjectRepository, id: string, ownerId: string): Promise<Project> {
  const project = await projects.get(id)
  if (project.ownerId !== ownerId) throw new NotFoundError(`Project ${id} not found`)
  return project
}

export class CreateProject {
  constructor(
    private readonly projects: ProjectRepository,
    private readonly ids: IdGenerator,
    private readonly clock: Clock,
  ) {}

  async execute(input: { ownerId: string; name: string; kind?: ProjectKind }): Promise<Project> {
    const project = newProject({ id: this.ids.next(), name: input.name, kind: input.kind, ownerId: input.ownerId, now: this.clock.now() })
    await this.projects.save(project)
    return project
  }
}

export class GetProject {
  constructor(private readonly projects: ProjectRepository) {}

  execute(input: { id: string; ownerId: string }): Promise<Project> {
    return getOwnedProject(this.projects, input.id, input.ownerId)
  }
}

export class SaveProject {
  constructor(
    private readonly projects: ProjectRepository,
    private readonly clock: Clock,
  ) {}

  async execute(input: { id: string; ownerId: string; name: string; plan: Plan }): Promise<Project> {
    const existing = await getOwnedProject(this.projects, input.id, input.ownerId)
    const now = this.clock.now()
    const updated = replacePlan(renameProject(existing, input.name, now), assertValidPlan(input.plan), now)
    await this.projects.save(updated)
    return updated
  }
}

export class ShareProject {
  constructor(
    private readonly projects: ProjectRepository,
    private readonly ids: IdGenerator,
    private readonly clock: Clock,
  ) {}

  async execute(input: { id: string; ownerId: string }): Promise<{ shareToken: string }> {
    const project = shareProject(await getOwnedProject(this.projects, input.id, input.ownerId), this.ids.next(), this.clock.now())
    await this.projects.save(project)
    return { shareToken: project.shareToken! }
  }
}

export class GetSharedProject {
  constructor(private readonly projects: ProjectRepository) {}

  execute(input: { shareToken: string }): Promise<Project> {
    return this.projects.getByShareToken(input.shareToken)
  }
}

export class ListProjects {
  constructor(private readonly projects: ProjectRepository) {}

  execute(input: { ownerId: string }): Promise<Project[]> {
    return this.projects.list(input.ownerId)
  }
}

export class DeleteProject {
  constructor(private readonly projects: ProjectRepository) {}

  async execute(input: { id: string; ownerId: string }): Promise<void> {
    await getOwnedProject(this.projects, input.id, input.ownerId)
    await this.projects.delete(input.id)
  }
}
