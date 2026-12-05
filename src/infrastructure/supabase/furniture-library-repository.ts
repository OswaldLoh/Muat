import 'server-only'
import type { SupabaseClient } from '@supabase/supabase-js'
import type { FurnitureLibraryRepository } from '@/application/ports/furniture-library-repository'
import type { LibraryItem } from '@/domain/library/library-item'
import type { MountKind, Placement } from '@/domain/plan/plan'
import type { Dimensions } from '@/domain/shared/dimensions'
import { NotFoundError } from '@/domain/shared/errors'

type Row = {
  id: string
  name: string
  dims: Dimensions
  model_url: string | null
  source_image_url: string | null
  price_rm: number | null
  seller_url: string | null
  placement: Placement
  mount_kind: MountKind | null
  created_at: string
  updated_at: string
}

const toItem = (r: Row): LibraryItem => ({
  id: r.id,
  name: r.name,
  dims: r.dims,
  modelUrl: r.model_url,
  sourceImageUrl: r.source_image_url,
  priceRM: r.price_rm,
  sellerUrl: r.seller_url,
  placement: r.placement,
  mountKind: r.mount_kind,
  createdAt: new Date(r.created_at),
  updatedAt: new Date(r.updated_at),
})

const toRow = (i: LibraryItem): Row => ({
  id: i.id,
  name: i.name,
  dims: i.dims,
  model_url: i.modelUrl,
  source_image_url: i.sourceImageUrl,
  price_rm: i.priceRM,
  seller_url: i.sellerUrl,
  placement: i.placement,
  mount_kind: i.mountKind,
  created_at: i.createdAt.toISOString(),
  updated_at: i.updatedAt.toISOString(),
})

export class SupabaseFurnitureLibraryRepository implements FurnitureLibraryRepository {
  constructor(private readonly db: SupabaseClient) {}

  async list(): Promise<LibraryItem[]> {
    const { data, error } = await this.db.from('furniture_library').select('*').order('created_at', { ascending: false }).returns<Row[]>()
    if (error) throw new Error(`Loading furniture library failed: ${error.message}`)
    return (data ?? []).map(toItem)
  }

  async find(id: string): Promise<LibraryItem | null> {
    const { data, error } = await this.db.from('furniture_library').select('*').eq('id', id).maybeSingle<Row>()
    if (error) throw new Error(`Loading library item failed: ${error.message}`)
    return data ? toItem(data) : null
  }

  async save(item: LibraryItem): Promise<void> {
    const { error } = await this.db.from('furniture_library').upsert(toRow(item))
    if (error) throw new Error(`Saving library item ${item.id} failed: ${error.message}`)
  }

  async delete(id: string): Promise<void> {
    const { data, error } = await this.db.from('furniture_library').delete().eq('id', id).select('id')
    if (error) throw new Error(`Deleting library item ${id} failed: ${error.message}`)
    if (!data || data.length === 0) throw new NotFoundError(`Library item ${id} not found`)
  }
}
