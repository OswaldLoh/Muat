import type { CategoryRepository } from '../ports/category-repository'
import { DEFAULT_CATEGORIES, type Category } from '@/domain/furniture/category'
import { NotFoundError } from '@/domain/shared/errors'

/** In-memory categories for use-case tests, seeded with the defaults. */
export class MemoryCategories implements CategoryRepository {
  items: Category[] = DEFAULT_CATEGORIES.map((name, i) => ({
    id: `cat-${i}`,
    name,
    createdAt: new Date('2026-01-01T00:00:00Z'),
    updatedAt: new Date('2026-01-01T00:00:00Z'),
  }))
  /** Presets' category names, renamed along with the category (as the real stores do). */
  renamed: [string, string][] = []
  async list() {
    return [...this.items].sort((a, b) => a.name.localeCompare(b.name))
  }
  async add(c: Category) {
    this.items.push(c)
  }
  async rename(id: string, name: string, now: Date) {
    const i = this.items.findIndex(c => c.id === id)
    if (i < 0) throw new NotFoundError('Category not found')
    this.renamed.push([this.items[i].name, name])
    this.items[i] = { ...this.items[i], name, updatedAt: now }
    return this.items[i]
  }
}
