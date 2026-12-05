import type { Project } from '@/domain/project/project'

export interface ProjectRepository {
  /** Throws NotFoundError when the project does not exist. */
  get(id: string): Promise<Project>
  /** Throws NotFoundError when no project has this share token. */
  getByShareToken(token: string): Promise<Project>
  /** User-owned projects, most recently updated first; preset projects are excluded. */
  list(): Promise<Project[]>
  save(project: Project): Promise<void>
  /** Throws NotFoundError when the project does not exist. */
  delete(id: string): Promise<void>
}

/** Admin-curated starter rooms and houses in the Suggested catalogue. */
export interface PresetProjectRepository {
  /** Live (non-retired) presets of the given kind, most recently updated first. */
  list(kind: 'room' | 'house'): Promise<Project[]>
  /** Live presets of all kinds, most recently updated first. */
  listAll(): Promise<Project[]>
  /** Writes a preset through the admin RPC (bypasses the regular save guard). */
  save(project: Project): Promise<void>
  /** Soft-retires the preset so it no longer appears in Suggested; existing clones keep working. */
  retire(id: string): Promise<void>
}
