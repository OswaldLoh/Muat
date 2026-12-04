import 'server-only'
import type { SupabaseClient } from '@supabase/supabase-js'
import type { ProjectRepository } from '@/application/ports/project-repository'
import { NotFoundError } from '@/domain/shared/errors'
import type { Plan } from '@/domain/plan/plan'
import type { Project } from '@/domain/project/project'

type ProjectRow = {
  id: string
  name: string
  kind: 'room' | 'house' | null
  plan: Plan
  share_token: string | null
  created_at: string
  updated_at: string
}

const toProject = (row: ProjectRow): Project => ({
  id: row.id,
  name: row.name,
  kind: row.kind ?? 'room',
  plan: row.plan,
  shareToken: row.share_token,
  createdAt: new Date(row.created_at),
  updatedAt: new Date(row.updated_at),
})

const toRow = (p: Project): ProjectRow => ({
  id: p.id,
  name: p.name,
  kind: p.kind,
  plan: p.plan,
  share_token: p.shareToken,
  created_at: p.createdAt.toISOString(),
  updated_at: p.updatedAt.toISOString(),
})

export class SupabaseProjectRepository implements ProjectRepository {
  constructor(private readonly db: SupabaseClient) {}

  async get(id: string): Promise<Project> {
    return this.findOne('id', id, `Project ${id} not found`)
  }

  async getByShareToken(token: string): Promise<Project> {
    return this.findOne('share_token', token, 'Shared project not found')
  }

  async list(): Promise<Project[]> {
    const { data, error } = await this.db
      .from('projects')
      .select('*')
      .order('updated_at', { ascending: false })
      .limit(100)
      .returns<ProjectRow[]>()
    if (error) throw new Error(`Listing projects failed: ${error.message}`)
    return (data ?? []).map(toProject)
  }

  async save(project: Project): Promise<void> {
    const { error } = await this.db.from('projects').upsert(toRow(project))
    if (error) throw new Error(`Saving project ${project.id} failed: ${error.message}`)
  }

  async delete(id: string): Promise<void> {
    const { data, error } = await this.db.from('projects').delete().eq('id', id).select('id')
    if (error) throw new Error(`Deleting project ${id} failed: ${error.message}`)
    if (!data?.length) throw new NotFoundError(`Project ${id} not found`)
  }

  private async findOne(column: 'id' | 'share_token', value: string, notFound: string): Promise<Project> {
    const { data, error } = await this.db.from('projects').select('*').eq(column, value).maybeSingle<ProjectRow>()
    if (error) throw new Error(`Loading project failed: ${error.message}`)
    if (!data) throw new NotFoundError(notFound)
    return toProject(data)
  }
}
