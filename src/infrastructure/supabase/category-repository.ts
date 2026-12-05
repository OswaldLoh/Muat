import 'server-only'
import type { SupabaseClient } from '@supabase/supabase-js'
import type { CategoryRepository } from '@/application/ports/category-repository'
import type { Category } from '@/domain/furniture/category'
import { InvalidStateError, NotFoundError } from '@/domain/shared/errors'

type CategoryRow = { id: string; name: string; created_at: string; updated_at: string }

const toCategory = (r: CategoryRow): Category => ({
  id: r.id,
  name: r.name,
  createdAt: new Date(r.created_at),
  updatedAt: new Date(r.updated_at),
})

// Postgres unique_violation: another request took the name first.
const taken = (code: string | undefined, name: string) =>
  code === '23505' ? new InvalidStateError(`There is already a category called ${name}`) : null

/** furniture_categories (migration 0008). */
export class SupabaseCategoryRepository implements CategoryRepository {
  constructor(private readonly db: SupabaseClient) {}

  async list(): Promise<Category[]> {
    const { data, error } = await this.db.from('furniture_categories').select('*').order('name').returns<CategoryRow[]>()
    if (error) throw new Error(`Listing categories failed: ${error.message}`)
    return (data ?? []).map(toCategory)
  }

  async add(c: Category): Promise<void> {
    const { error } = await this.db.from('furniture_categories').insert({
      id: c.id,
      name: c.name,
      created_at: c.createdAt.toISOString(),
      updated_at: c.updatedAt.toISOString(),
    })
    if (error) throw taken(error.code, c.name) ?? new Error(`Adding category failed: ${error.message}`)
  }

  async rename(id: string, name: string, now: Date): Promise<Category> {
    const { data, error } = await this.db.rpc('rename_furniture_category', { p_id: id, p_name: name, p_now: now.toISOString() })
    if (error) throw taken(error.code, name) ?? new Error(`Renaming category failed: ${error.message}`)
    const rows = (data ?? []) as CategoryRow[]
    if (!rows.length) throw new NotFoundError('Category not found')
    return toCategory(rows[0])
  }
}
