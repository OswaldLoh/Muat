import type { Plan } from '@/domain/plan/plan'
import { assertValidPlan } from '@/domain/plan/plan-operations'
import { newProject, renameProject, replacePlan, shareProject, type Project, type ProjectKind } from '@/domain/project/project'
import { assertOwns } from '@/domain/user/access'
import type { Actor } from '@/domain/user/user'
import type { ProjectRepository } from '../ports/project-repository'
import type { Clock, IdGenerator } from '../ports/system'

const NOT_FOUND = "We couldn't find this room"

/** Loads a project the actor may open: their own, or (administrators) a shared preset. */
async function ownProject(projects: ProjectRepository, id: string, actor: Actor): Promise<Project> {
  const project = await projects.get(id)
  assertOwns(project, actor, NOT_FOUND)
  return project
}

export class CreateProject {
  constructor(
    private readonly projects: ProjectRepository,
    private readonly ids: IdGenerator,
    private readonly clock: Clock,
  ) {}

  async execute(input: { actor: Actor; name: string; kind?: ProjectKind }): Promise<Project> {
    const project = newProject({ id: this.ids.next(), name: input.name, kind: input.kind, now: this.clock.now(), ownerId: input.actor.id })
    await this.projects.save(project)
    return project
  }
}

export class GetProject {
  constructor(private readonly projects: ProjectRepository) {}

  execute(input: { actor: Actor; id: string }): Promise<Project> {
    return ownProject(this.projects, input.id, input.actor)
  }
}

export class SaveProject {
  constructor(
    private readonly projects: ProjectRepository,
    private readonly clock: Clock,
  ) {}

  async execute(input: { actor: Actor; id: string; name: string; plan: Plan }): Promise<Project> {
    const existing = await ownProject(this.projects, input.id, input.actor)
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

  async execute(input: { actor: Actor; id: string }): Promise<{ shareToken: string }> {
    const project = shareProject(await ownProject(this.projects, input.id, input.actor), this.ids.next(), this.clock.now())
    await this.projects.save(project)
    return { shareToken: project.shareToken! }
  }
}

/** Anyone with the link, signed in or not: the share token is the permission. */
export class GetSharedProject {
  constructor(private readonly projects: ProjectRepository) {}

  execute(input: { shareToken: string }): Promise<Project> {
    return this.projects.getByShareToken(input.shareToken)
  }
}

export class ListProjects {
  constructor(private readonly projects: ProjectRepository) {}

  execute(input: { actor: Actor }): Promise<Project[]> {
    return this.projects.list(input.actor.id)
  }
}

export class DeleteProject {
  constructor(private readonly projects: ProjectRepository) {}

  async execute(input: { actor: Actor; id: string }): Promise<void> {
    await ownProject(this.projects, input.id, input.actor)
    return this.projects.delete(input.id)
  }
}
