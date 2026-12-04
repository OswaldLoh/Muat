import type { Project } from '@/domain/project/project'

export interface ProjectRepository {
  /** Throws NotFoundError when the project does not exist. */
  get(id: string): Promise<Project>
  /** Throws NotFoundError when no project has this share token. */
  getByShareToken(token: string): Promise<Project>
  save(project: Project): Promise<void>
}
