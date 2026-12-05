import 'server-only'
import type { SupabaseClient } from '@supabase/supabase-js'
import type { FurnitureLibrary } from '@/application/ports/furniture-library'
import type { PresetProjectRepository, ProjectRepository } from '@/application/ports/project-repository'
import type { LibraryItem } from '@/domain/furniture/library-item'
import { NotFoundError } from '@/domain/shared/errors'
import type { Project } from '@/domain/project/project'
import { toPresetSaveArgs, toProject, toSaveArgs, type FurnitureItemRow, type ProjectRowWithFurniture } from './furniture-rows'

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
    // Preset rooms/houses live in the Suggested catalogue; the dashboard shows only the user's own.
    const { data, error } = await this.db
      .from('projects')
      .select(PROJECT_WITH_FURNITURE)
      .eq('owner_id', ownerId)
      .eq('is_preset', false)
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

export class SupabasePresetProjectRepository implements PresetProjectRepository {
  constructor(private readonly db: SupabaseClient) {}

  async list(kind: 'room' | 'house'): Promise<Project[]> {
    const { data, error } = await this.db
      .from('projects')
      .select(PROJECT_WITH_FURNITURE)
      .eq('is_preset', true)
      .eq('kind', kind)
      .order('updated_at', { ascending: false })
      .limit(100)
      .returns<ProjectRowWithFurniture[]>()
    if (error) throw new Error(`Listing preset ${kind}s failed: ${error.message}`)
    return (data ?? []).map(toProject)
  }

  async listAll(): Promise<Project[]> {
    const { data, error } = await this.db
      .from('projects')
      .select(PROJECT_WITH_FURNITURE)
      .eq('is_preset', true)
      // Drafts (never saved by the administrator) stay out of users' Suggested.
      .not('published_at', 'is', null)
      .order('updated_at', { ascending: false })
      .limit(200)
      .returns<ProjectRowWithFurniture[]>()
    if (error) throw new Error(`Listing preset projects failed: ${error.message}`)
    return (data ?? []).map(toProject)
  }

  async save(project: Project): Promise<void> {
    const { error } = await this.db.rpc('save_preset_project', toPresetSaveArgs(project))
    if (error) throw new Error(`Saving preset project ${project.id} failed: ${error.message}`)
  }

  async setPublished(id: string, publishedAt: Date | null): Promise<void> {
    const { data, error } = await this.db
      .from('projects')
      .update({ published_at: publishedAt?.toISOString() ?? null })
      .eq('id', id)
      .eq('is_preset', true)
      .select('id')
    if (error) throw new Error(`Publishing preset ${id} failed: ${error.message}`)
    if (!data?.length) throw new NotFoundError(`Preset ${id} not found`)
  }

  async delete(id: string): Promise<void> {
    // Placements go with the project (on delete cascade). The is_preset check keeps this from ever
    // deleting a user's own project.
    const { data, error } = await this.db.from('projects').delete().eq('id', id).eq('is_preset', true).select('id')
    if (error) throw new Error(`Deleting preset ${id} failed: ${error.message}`)
    if (!data?.length) throw new NotFoundError(`Preset ${id} not found`)
  }
}

type LibraryRow = FurnitureItemRow & {
  owner_id?: string | null
  created_at: string
  project_furniture: { id: string; project_id: string; projects: { name: string } | null }[] | null
}

export class SupabaseFurnitureLibrary implements FurnitureLibrary {
  constructor(private readonly db: SupabaseClient) {}

  async list(ownerId: string): Promise<LibraryItem[]> {
    const { data, error } = await this.db
      .from('furniture_items')
      .select('*, project_furniture(id, project_id, projects(name))')
      .eq('owner_id', ownerId)
      // Catalogue presets have their own list (Catalogue); "My furniture" is what users added.
      .eq('is_preset', false)
      .order('created_at', { ascending: false })
      .limit(200)
      .returns<LibraryRow[]>()
    if (error) throw new Error(`Listing furniture failed: ${error.message}`)
    return (data ?? []).map(toLibraryItem)
  }

  async get(id: string): Promise<LibraryItem> {
    const { data, error } = await this.db
      .from('furniture_items')
      .select('*, project_furniture(id, project_id, projects(name))')
      .eq('id', id)
      .eq('is_preset', false)
      .maybeSingle<LibraryRow>()
    if (error) throw new Error(`Loading furniture failed: ${error.message}`)
    if (!data) throw new NotFoundError('That item is no longer in your furniture')
    return toLibraryItem(data)
  }

  async update(item: LibraryItem): Promise<void> {
    const { data, error } = await this.db
      .from('furniture_items')
      .update({
        name: item.name,
        w: item.dims.w,
        d: item.dims.d,
        h: item.dims.h,
        price_rm: item.priceRM,
        seller_url: item.sellerUrl,
        source_image_url: item.sourceImageUrl,
        model_url: item.modelUrl,
        generation_job_id: item.generationJobId,
        category: item.category,
        remark: item.remark,
        updated_at: new Date().toISOString(),
      })
      .eq('id', item.id)
      .eq('is_preset', false)
      .select('id')
    if (error) throw new Error(`Saving furniture failed: ${error.message}`)
    if (!data?.length) throw new NotFoundError('That item is no longer in your furniture')
  }

  async add(item: LibraryItem): Promise<void> {
    const { error } = await this.db.from('furniture_items').insert({
      id: item.id,
      owner_id: item.ownerId ?? null,
      name: item.name,
      w: item.dims.w,
      d: item.dims.d,
      h: item.dims.h,
      price_rm: item.priceRM,
      seller_url: item.sellerUrl,
      source_image_url: item.sourceImageUrl,
      model_url: item.modelUrl,
      generation_job_id: item.generationJobId,
      category: item.category,
      remark: item.remark,
    })
    if (error) throw new Error(`Saving furniture failed: ${error.message}`)
  }
}

function toLibraryItem(r: LibraryRow): LibraryItem {
  // One placement in a live project, to open the item in the furniture editor.
  const placed = r.project_furniture?.find(p => p.projects) ?? null
  return {
    id: r.id,
    ownerId: r.owner_id ?? null,
    name: r.name,
    dims: { w: r.w, d: r.d, h: r.h },
    modelUrl: r.model_url,
    sourceImageUrl: r.source_image_url,
    sellerUrl: r.seller_url,
    category: r.category ?? null,
    remark: r.remark ?? null,
    priceRM: r.price_rm,
    generationJobId: r.generation_job_id,
    usedIn: placed?.projects?.name ?? null,
    usedAt: placed ? { projectId: placed.project_id, furnitureId: placed.id } : null,
    createdAt: new Date(r.created_at),
  }
}
