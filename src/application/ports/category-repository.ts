import type { Category } from '@/domain/furniture/category'

export interface CategoryRepository {
  /** Every category, by name. */
  list(): Promise<Category[]>
  add(category: Category): Promise<void>
  /**
   * Renames a category and, in the same step, every preset filed under its old name.
   * Throws NotFoundError if unknown.
   */
  rename(id: string, name: string, now: Date): Promise<Category>
}
