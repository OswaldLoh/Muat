import 'server-only'
import { randomUUID } from 'node:crypto'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import path from 'node:path'
import type { CategoryRepository } from '@/application/ports/category-repository'
import { DEFAULT_CATEGORIES, sameCategoryName, type Category } from '@/domain/furniture/category'
import { NotFoundError } from '@/domain/shared/errors'
import { LOCAL_DATA_DIR } from './local-store'

type Stored = { id: string; name: string; createdAt: string; updatedAt: string }

/** Development fallback: categories in .data/categories.json, seeded with the defaults on first use. */
export class LocalCategoryRepository implements CategoryRepository {
  private readonly file = path.join(LOCAL_DATA_DIR, 'categories.json')
  private readonly presetsFile = path.join(LOCAL_DATA_DIR, 'presets.json')

  private async read(): Promise<Stored[]> {
    try {
      return JSON.parse(await readFile(this.file, 'utf8')) as Stored[]
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error
      const now = new Date().toISOString()
      const seeded = DEFAULT_CATEGORIES.map(name => ({ id: randomUUID(), name, createdAt: now, updatedAt: now }))
      await this.write(seeded)
      return seeded
    }
  }

  private async write(items: Stored[]) {
    await mkdir(LOCAL_DATA_DIR, { recursive: true })
    await writeFile(this.file, JSON.stringify(items, null, 2))
  }

  async list(): Promise<Category[]> {
    return (await this.read())
      .map(c => ({ id: c.id, name: c.name, createdAt: new Date(c.createdAt), updatedAt: new Date(c.updatedAt) }))
      .sort((a, b) => a.name.localeCompare(b.name))
  }

  async add(c: Category): Promise<void> {
    await this.write([...(await this.read()), { id: c.id, name: c.name, createdAt: c.createdAt.toISOString(), updatedAt: c.updatedAt.toISOString() }])
  }

  async rename(id: string, name: string, now: Date): Promise<Category> {
    const items = await this.read()
    const target = items.find(c => c.id === id)
    if (!target) throw new NotFoundError('Category not found')
    // Presets file under the old name move with the category.
    try {
      const presets = JSON.parse(await readFile(this.presetsFile, 'utf8')) as { category: string }[]
      for (const p of presets) if (sameCategoryName(p.category, target.name)) p.category = name
      await writeFile(this.presetsFile, JSON.stringify(presets, null, 2))
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error
    }
    target.name = name
    target.updatedAt = now.toISOString()
    await this.write(items)
    return { id, name, createdAt: new Date(target.createdAt), updatedAt: now }
  }
}
