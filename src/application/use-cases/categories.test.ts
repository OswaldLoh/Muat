import { describe, expect, it } from 'vitest'
import type { PresetCatalogue } from '../ports/preset-catalogue'
import type { Preset } from '@/domain/furniture/preset'
import { InvalidStateError, NotFoundError, ValidationError } from '@/domain/shared/errors'
import { AddCategory, existingCategory, ListCategories, RenameCategory } from './categories'
import { MemoryCategories } from './categories.test-support'

const preset = (id: string, category: string): Preset => ({
  id,
  name: id,
  category,
  dims: { w: 1, d: 1, h: 1 },
  modelUrl: null,
  sourceImageUrl: null,
  sellerUrl: null,
  priceRM: null,
  remark: null,
  createdAt: new Date(),
})
const catalogue = (presets: Preset[]): PresetCatalogue => ({
  list: async () => presets,
  add: async () => {},
  update: async () => {
    throw new Error('unused')
  },
  retire: async () => {},
})
const ids = { next: () => 'cat-new' }
const clock = { now: () => new Date('2026-12-05T00:00:00Z') }

describe('categories', () => {
  it('lists every category with how many catalogue items are in it', async () => {
    const report = await new ListCategories(new MemoryCategories(), catalogue([preset('a', 'Tables'), preset('b', 'tables'), preset('c', 'Beds')])).execute()
    expect(report.find(c => c.name === 'Tables')?.itemCount).toBe(2)
    expect(report.find(c => c.name === 'Beds')?.itemCount).toBe(1)
    expect(report.find(c => c.name === 'Lighting')?.itemCount).toBe(0)
  })

  it('adds a category with a tidied name and refuses a duplicate or blank one', async () => {
    const repo = new MemoryCategories()
    const add = new AddCategory(repo, ids, clock)
    expect(await add.execute({ name: '  Outdoor   furniture ' })).toMatchObject({ id: 'cat-new', name: 'Outdoor furniture', itemCount: 0 })
    await expect(add.execute({ name: 'outdoor furniture' })).rejects.toThrow(InvalidStateError)
    await expect(add.execute({ name: '   ' })).rejects.toThrow(ValidationError)
  })

  it('renames a category, carrying its items, and refuses a name another category has', async () => {
    const repo = new MemoryCategories()
    const tables = (await repo.list()).find(c => c.name === 'Tables')!
    const rename = new RenameCategory(repo, catalogue([preset('a', 'Dining tables')]), clock)
    expect(await rename.execute({ id: tables.id, name: 'Dining tables' })).toMatchObject({ name: 'Dining tables', itemCount: 1 })
    expect(repo.renamed).toEqual([['Tables', 'Dining tables']])
    await expect(rename.execute({ id: tables.id, name: 'beds' })).rejects.toThrow(InvalidStateError)
    await expect(rename.execute({ id: 'missing', name: 'Anything' })).rejects.toThrow(NotFoundError)
  })

  it('files presets only under an existing category, in its stored spelling', async () => {
    const repo = new MemoryCategories()
    expect(await existingCategory(repo, ' lighting ')).toBe('Lighting')
    await expect(existingCategory(repo, 'Cars')).rejects.toThrow(ValidationError)
  })
})
