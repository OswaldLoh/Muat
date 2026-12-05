import 'server-only'
import type { SupabaseClient } from '@supabase/supabase-js'
import type { PresetCatalogue } from '@/application/ports/preset-catalogue'
import type { Preset } from '@/domain/furniture/preset'
import { NotFoundError } from '@/domain/shared/errors'
import type { FurnitureItemRow } from './furniture-rows'

type PresetRow = FurnitureItemRow & { category: string | null; remark: string | null; created_at: string }

const toPreset = (r: PresetRow): Preset => ({
  id: r.id,
  name: r.name,
  category: r.category ?? 'Other',
  dims: { w: r.w, d: r.d, h: r.h },
  modelUrl: r.model_url,
  sourceImageUrl: r.source_image_url,
  sellerUrl: r.seller_url,
  priceRM: r.price_rm,
  remark: r.remark ?? null,
  createdAt: new Date(r.created_at),
})

/** Presets are furniture_items rows with is_preset = true (migration 0007). */
export class SupabasePresetCatalogue implements PresetCatalogue {
  constructor(private readonly db: SupabaseClient) {}

  async update(p: Omit<Preset, 'createdAt'>): Promise<Preset> {
    const { data, error } = await this.db
      .from('furniture_items')
      .update({
        name: p.name,
        category: p.category,
        remark: p.remark,
        w: p.dims.w,
        d: p.dims.d,
        h: p.dims.h,
        price_rm: p.priceRM,
        seller_url: p.sellerUrl,
        source_image_url: p.sourceImageUrl,
        model_url: p.modelUrl,
        updated_at: new Date().toISOString(),
      })
      .eq('id', p.id)
      .eq('is_preset', true)
      .is('retired_at', null)
      .select('*')
      .returns<PresetRow[]>()
    if (error) throw new Error(`Updating preset failed: ${error.message}`)
    if (!data?.length) throw new NotFoundError('Preset not found')
    return toPreset(data[0])
  }

  async list(): Promise<Preset[]> {
    const { data, error } = await this.db
      .from('furniture_items')
      .select('*')
      .eq('is_preset', true)
      .is('retired_at', null)
      .order('category')
      .order('name')
      .limit(500)
      .returns<PresetRow[]>()
    if (error) throw new Error(`Listing presets failed: ${error.message}`)
    return (data ?? []).map(toPreset)
  }

  async add(p: Preset): Promise<void> {
    const { error } = await this.db.from('furniture_items').insert({
      id: p.id,
      name: p.name,
      category: p.category,
      w: p.dims.w,
      d: p.dims.d,
      h: p.dims.h,
      price_rm: p.priceRM,
      seller_url: p.sellerUrl,
      source_image_url: p.sourceImageUrl,
      model_url: p.modelUrl,
      remark: p.remark,
      is_preset: true,
      created_at: p.createdAt.toISOString(),
      updated_at: p.createdAt.toISOString(),
    })
    if (error) throw new Error(`Adding preset failed: ${error.message}`)
  }

  async retire(id: string): Promise<void> {
    const { data, error } = await this.db
      .from('furniture_items')
      .update({ retired_at: new Date().toISOString() })
      .eq('id', id)
      .eq('is_preset', true)
      .is('retired_at', null)
      .select('id')
    if (error) throw new Error(`Removing preset failed: ${error.message}`)
    if (!data?.length) throw new NotFoundError('Preset not found')
  }
}
