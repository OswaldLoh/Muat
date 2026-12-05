import type { Project } from '@/domain/project/project'

export interface ProjectRepository {
  /** Throws NotFoundError when the project does not exist. */
  get(id: string): Promise<Project>
  /** Throws NotFoundError when no project has this share token. */
  getByShareToken(token: string): Promise<Project>
  /** The owner's projects, most recently updated first. */
  list(ownerId: string): Promise<Project[]>
  save(project: Project): Promise<void>
  /** Throws NotFoundError when the project does not exist. */
  delete(id: string): Promise<void>
}
