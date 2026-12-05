import 'server-only'
import type { SupabaseClient } from '@supabase/supabase-js'
import type { FurnitureLibrary } from '@/application/ports/furniture-library'
import type { ProjectRepository } from '@/application/ports/project-repository'
import type { LibraryItem } from '@/domain/furniture/library-item'
import { NotFoundError } from '@/domain/shared/errors'
import type { Project } from '@/domain/project/project'
import { toProject, toSaveArgs, type FurnitureItemRow, type ProjectRowWithFurniture } from './furniture-rows'

/** A project row with its placements and each placement's library item (migration 0005). */
const PROJECT_WITH_FURNITURE = '*, project_furniture(*, furniture_items(*))'

export class SupabaseProjectRepository implements ProjectRepository {
  constructor(private readonly db: SupabaseClient) {}

  async get(id: string): Promise<Project> {
    return this.findOne('id', id, `Project ${id} not found`)
  }

  async getByShareToken(token: string): Promise<Project> {
    return this.findOne('share_token', token, 'Shared project not found')
  }

  async list(ownerId: string): Promise<Project[]> {
    const { data, error } = await this.db
      .from('projects')
      .select(PROJECT_WITH_FURNITURE)
      .eq('owner_id', ownerId)
      .order('updated_at', { ascending: false })
      .limit(100)
      .returns<ProjectRowWithFurniture[]>()
    if (error) throw new Error(`Listing projects failed: ${error.message}`)
    return (data ?? []).map(toProject)
  }

  /** Project, library items and placements in one transaction (save_project in migration 0005). */
  async save(project: Project): Promise<void> {
    const { error } = await this.db.rpc('save_project', toSaveArgs(project))
    if (error) throw new Error(`Saving project ${project.id} failed: ${error.message}`)
    // save_project() does not know about owners (and never changes one): claim an unowned row here, once.
    if (project.ownerId) {
      const claim = await this.db.from('projects').update({ owner_id: project.ownerId }).eq('id', project.id).is('owner_id', null)
      if (claim.error) throw new Error(`Saving project ${project.id} failed: ${claim.error.message}`)
    }
  }

  async delete(id: string): Promise<void> {
    // Placements go with the project (on delete cascade); library items stay for reuse.
    const { data, error } = await this.db.from('projects').delete().eq('id', id).select('id')
    if (error) throw new Error(`Deleting project ${id} failed: ${error.message}`)
    if (!data?.length) throw new NotFoundError(`Project ${id} not found`)
  }

  private async findOne(column: 'id' | 'share_token', value: string, notFound: string): Promise<Project> {
    const { data, error } = await this.db
      .from('projects')
      .select(PROJECT_WITH_FURNITURE)
      .eq(column, value)
      .maybeSingle<ProjectRowWithFurniture>()
    if (error) throw new Error(`Loading project failed: ${error.message}`)
    if (!data) throw new NotFoundError(notFound)
    return toProject(data)
  }
}

type LibraryRow = FurnitureItemRow & {
  created_at: string
  project_furniture: { id: string; project_id: string; projects: { name: string; owner_id: string } | null }[] | null
}

export class SupabaseFurnitureLibrary implements FurnitureLibrary {
  constructor(private readonly db: SupabaseClient) {}

  async list(ownerId: string): Promise<LibraryItem[]> {
    // Inner joins: only items placed in one of this owner's rooms.
    const { data, error } = await this.db
      .from('furniture_items')
      .select('*, project_furniture!inner(id, project_id, projects!inner(name, owner_id))')
      .eq('project_furniture.projects.owner_id', ownerId)
      // Catalogue presets have their own list (Catalogue); "My furniture" is what users added.
      .eq('is_preset', false)
      .order('created_at', { ascending: false })
      .limit(200)
      .returns<LibraryRow[]>()
    if (error) throw new Error(`Listing furniture failed: ${error.message}`)
    return (data ?? []).map(r => {
      // One placement in a live project, to open the item in the furniture editor.
      const placed = r.project_furniture?.find(p => p.projects) ?? null
      return {
        id: r.id,
        name: r.name,
        dims: { w: r.w, d: r.d, h: r.h },
        modelUrl: r.model_url,
        sourceImageUrl: r.source_image_url,
        sellerUrl: r.seller_url,
        priceRM: r.price_rm,
        generationJobId: r.generation_job_id,
        usedIn: placed?.projects?.name ?? null,
        usedAt: placed ? { projectId: placed.project_id, furnitureId: placed.id } : null,
        createdAt: new Date(r.created_at),
      }
    })
  }
}
