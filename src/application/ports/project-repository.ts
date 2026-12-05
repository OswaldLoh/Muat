import type { Project } from '@/domain/project/project'

export interface ProjectRepository {
  /** Throws NotFoundError when the project does not exist. */
  get(id: string): Promise<Project>
  /** Throws NotFoundError when no project has this share token. */
  getByShareToken(token: string): Promise<Project>
  /** The owner's user projects, most recently updated first; preset projects are excluded. */
  list(ownerId: string): Promise<Project[]>
  save(project: Project): Promise<void>
  /** Throws NotFoundError when the project does not exist. */
  delete(id: string): Promise<void>
}

/** Admin-curated starter rooms and houses in the Suggested catalogue. */
export interface PresetProjectRepository {
  /** All presets of the given kind, drafts included (administrator view), most recently updated first. */
  list(kind: 'room' | 'house'): Promise<Project[]>
  /** Published presets of all kinds (users' Suggested), most recently updated first. */
  listAll(): Promise<Project[]>
  /** Writes a preset through the admin RPC (bypasses the regular save guard). */
  save(project: Project): Promise<void>
  /** Publishes (shown in Suggested) or unpublishes (back to draft). Throws NotFoundError for an unknown preset. */
  setPublished(id: string, publishedAt: Date | null): Promise<void>
  /** Deletes the preset. Clones users already made are separate projects and stay. Throws NotFoundError. */
  delete(id: string): Promise<void>
}
