import type { Plan } from '@/domain/plan/plan'
import { assertValidPlan } from '@/domain/plan/plan-operations'
import { newProject, renameProject, replacePlan, shareProject, type Project, type ProjectKind } from '@/domain/project/project'
import type { ProjectRepository } from '../ports/project-repository'
import type { Clock, IdGenerator } from '../ports/system'

export class CreateProject {
  constructor(
    private readonly projects: ProjectRepository,
    private readonly ids: IdGenerator,
    private readonly clock: Clock,
  ) {}

  async execute(input: { name: string; kind?: ProjectKind }): Promise<Project> {
    const project = newProject({ id: this.ids.next(), name: input.name, kind: input.kind, now: this.clock.now() })
    await this.projects.save(project)
    return project
  }
}

export class GetProject {
  constructor(private readonly projects: ProjectRepository) {}

  execute(input: { id: string }): Promise<Project> {
    return this.projects.get(input.id)
  }
}

export class SaveProject {
  constructor(
    private readonly projects: ProjectRepository,
    private readonly clock: Clock,
  ) {}

  async execute(input: { id: string; name: string; plan: Plan }): Promise<Project> {
    const existing = await this.projects.get(input.id)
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

  async execute(input: { id: string }): Promise<{ shareToken: string }> {
    const project = shareProject(await this.projects.get(input.id), this.ids.next(), this.clock.now())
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

  execute(): Promise<Project[]> {
    return this.projects.list()
  }
}

export class DeleteProject {
  constructor(private readonly projects: ProjectRepository) {}

  execute(input: { id: string }): Promise<void> {
    return this.projects.delete(input.id)
  }
}
