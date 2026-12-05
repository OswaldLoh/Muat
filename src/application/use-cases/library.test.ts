import { describe, expect, it } from 'vitest'
import type { FurnitureLibraryRepository } from '../ports/furniture-library-repository'
import type { LibraryItem, LibraryItemInput } from '@/domain/library/library-item'
import { NotFoundError, ValidationError } from '@/domain/shared/errors'
import { dimensions } from '@/domain/shared/dimensions'
import { DeleteLibraryItem, ListLibrary, SaveLibraryItem } from './library'

class FakeLibrary implements FurnitureLibraryRepository {
  items = new Map<string, LibraryItem>()
  async list() {
    return [...this.items.values()].sort((a, b) => b.updatedAt.getTime() - a.updatedAt.getTime())
  }
  async find(id: string) {
    return this.items.get(id) ?? null
  }
  async save(item: LibraryItem) {
    this.items.set(item.id, item)
  }
  async delete(id: string) {
    if (!this.items.delete(id)) throw new NotFoundError(`Library item ${id} not found`)
  }
}

const input = (over: Partial<LibraryItemInput> = {}): LibraryItemInput => ({
  id: 'a',
  name: 'Sofa',
  dims: dimensions(200, 90, 80),
  modelUrl: null,
  sourceImageUrl: null,
  priceRM: null,
  sellerUrl: null,
  placement: 'floor',
  mountKind: null,
  ...over,
})

describe('library use cases', () => {
  it('saves, lists and deletes', async () => {
    const repo = new FakeLibrary()
    const clock = { now: () => new Date('2026-12-05T10:00:00Z') }
    await new SaveLibraryItem(repo, clock).execute(input())
    expect(await new ListLibrary(repo).execute()).toHaveLength(1)
    await new DeleteLibraryItem(repo).execute({ id: 'a' })
    expect(await new ListLibrary(repo).execute()).toHaveLength(0)
  })

  it('keeps createdAt when saving the same id again', async () => {
    const repo = new FakeLibrary()
    let now = new Date('2026-12-05T10:00:00Z')
    const save = new SaveLibraryItem(repo, { now: () => now })
    await save.execute(input())
    now = new Date('2026-12-05T11:00:00Z')
    const updated = await save.execute(input({ modelUrl: '/api/files/models/x.glb' }))
    expect(updated.createdAt).toEqual(new Date('2026-12-05T10:00:00Z'))
    expect(updated.updatedAt).toEqual(now)
    expect(updated.modelUrl).toBe('/api/files/models/x.glb')
  })

  it('defaults wall items to the "other" mount kind and clears it for floor items', async () => {
    const repo = new FakeLibrary()
    const save = new SaveLibraryItem(repo, { now: () => new Date() })
    expect((await save.execute(input({ id: 'w', placement: 'wall' }))).mountKind).toBe('other')
    expect((await save.execute(input({ id: 'f', mountKind: 'clock' }))).mountKind).toBeNull()
  })

  it('rejects blank names and negative prices', async () => {
    const save = new SaveLibraryItem(new FakeLibrary(), { now: () => new Date() })
    await expect(save.execute(input({ name: '   ' }))).rejects.toBeInstanceOf(ValidationError)
    await expect(save.execute(input({ priceRM: -1 }))).rejects.toBeInstanceOf(ValidationError)
  })

  it('reports deleting an unknown item', async () => {
    await expect(new DeleteLibraryItem(new FakeLibrary()).execute({ id: 'nope' })).rejects.toBeInstanceOf(NotFoundError)
  })
})
