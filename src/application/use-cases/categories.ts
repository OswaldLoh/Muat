import { categoryName, sameCategoryName, type Category } from '@/domain/furniture/category'
import { InvalidStateError, NotFoundError, ValidationError } from '@/domain/shared/errors'
import type { CategoryRepository } from '../ports/category-repository'
import type { PresetCatalogue } from '../ports/preset-catalogue'
import type { Clock, IdGenerator } from '../ports/system'

/** A category with how many live catalogue presets are filed under it (the admin report). */
export type CategoryReport = Category & { itemCount: number }

export class ListCategories {
  constructor(
    private readonly categories: CategoryRepository,
    private readonly catalogue: PresetCatalogue,
  ) {}

  async execute(): Promise<CategoryReport[]> {
    const [categories, presets] = await Promise.all([this.categories.list(), this.catalogue.list()])
    return categories.map(c => ({ ...c, itemCount: presets.filter(p => sameCategoryName(p.category, c.name)).length }))
  }
}

/** Administrators only: the route checks the admin session before calling this. */
export class AddCategory {
  constructor(
    private readonly categories: CategoryRepository,
    private readonly ids: IdGenerator,
    private readonly clock: Clock,
  ) {}

  async execute(input: { name: string }): Promise<CategoryReport> {
    const name = categoryName(input.name)
    if ((await this.categories.list()).some(c => sameCategoryName(c.name, name))) {
      throw new InvalidStateError(`There is already a category called ${name}`)
    }
    const now = this.clock.now()
    const category: Category = { id: this.ids.next(), name, createdAt: now, updatedAt: now }
    await this.categories.add(category)
    return { ...category, itemCount: 0 }
  }
}

/** Administrators only. Presets in the category move with it to the new name. */
export class RenameCategory {
  constructor(
    private readonly categories: CategoryRepository,
    private readonly catalogue: PresetCatalogue,
    private readonly clock: Clock,
  ) {}

  async execute(input: { id: string; name: string }): Promise<CategoryReport> {
    const name = categoryName(input.name)
    const all = await this.categories.list()
    if (!all.some(c => c.id === input.id)) throw new NotFoundError('Category not found')
    if (all.some(c => c.id !== input.id && sameCategoryName(c.name, name))) {
      throw new InvalidStateError(`There is already a category called ${name}`)
    }
    const renamed = await this.categories.rename(input.id, name, this.clock.now())
    const presets = await this.catalogue.list()
    return { ...renamed, itemCount: presets.filter(p => sameCategoryName(p.category, renamed.name)).length }
  }
}

/** Presets may only be filed under a category that exists. Returns its stored spelling. */
export async function existingCategory(categories: CategoryRepository, name: string): Promise<string> {
  const match = (await categories.list()).find(c => sameCategoryName(c.name, name))
  if (!match) throw new ValidationError(`Unknown category ${name.trim()}: add it under Categories first`)
  return match.name
}
