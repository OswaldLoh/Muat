import { describe, expect, it } from 'vitest'
import type { PresetCatalogue } from '../ports/preset-catalogue'
import type { Preset } from '@/domain/furniture/preset'
import { NotFoundError, ValidationError } from '@/domain/shared/errors'
import { AddPreset, ListPresets, RetirePreset, UpdatePreset } from './preset-catalogue'
import { MemoryCategories } from './categories.test-support'

class MemoryCatalogue implements PresetCatalogue {
  items: (Preset & { retired?: boolean })[] = []
  async list() {
    return this.items.filter(p => !p.retired)
  }
  async add(p: Preset) {
    this.items.push(p)
  }
  async update(p: Omit<Preset, 'createdAt'>) {
    const i = this.items.findIndex(x => x.id === p.id && !x.retired)
    if (i < 0) throw new NotFoundError('Preset not found')
    this.items[i] = { ...p, createdAt: this.items[i].createdAt }
    return this.items[i]
  }
  async retire(id: string) {
    const p = this.items.find(x => x.id === id && !x.retired)
    if (!p) throw new NotFoundError('Preset not found')
    p.retired = true
  }
}

const ids = { next: () => 'preset-1' }
const clock = { now: () => new Date('2026-12-05T00:00:00Z') }
const input = {
  name: '  Rattan armchair ',
  category: 'Sofas & chairs' as const,
  dims: { w: 70, d: 75, h: 80 },
  modelUrl: 'https://x/models/chair.glb',
  sourceImageUrl: null,
  sellerUrl: null,
  priceRM: 450,
  remark: null as string | null,
}

describe('preset catalogue', () => {
  it('adds a preset with a trimmed name, lists it, and retires it', async () => {
    const catalogue = new MemoryCatalogue()
    const added = await new AddPreset(catalogue, new MemoryCategories(), ids, clock).execute(input)
    expect(added).toMatchObject({ id: 'preset-1', name: 'Rattan armchair', category: 'Sofas & chairs', priceRM: 450 })
    expect(await new ListPresets(catalogue).execute()).toHaveLength(1)
    await new RetirePreset(catalogue).execute({ id: 'preset-1' })
    expect(await new ListPresets(catalogue).execute()).toHaveLength(0)
    await expect(new RetirePreset(catalogue).execute({ id: 'preset-1' })).rejects.toThrow(NotFoundError)
  })

  it('refuses a missing size, an unknown category, a blank name or a negative price', async () => {
    const add = new AddPreset(new MemoryCatalogue(), new MemoryCategories(), ids, clock)
    await expect(add.execute({ ...input, dims: { w: 0, d: 75, h: 80 } })).rejects.toThrow(ValidationError)
    await expect(add.execute({ ...input, category: 'Cars' })).rejects.toThrow(ValidationError)
    await expect(add.execute({ ...input, name: '   ' })).rejects.toThrow(ValidationError)
    await expect(add.execute({ ...input, priceRM: -1 })).rejects.toThrow(ValidationError)
  })

  it('edits a preset with the same rules, keeping its id and creation date', async () => {
    const catalogue = new MemoryCatalogue()
    const added = await new AddPreset(catalogue, new MemoryCategories(), ids, clock).execute(input)
    const update = new UpdatePreset(catalogue, new MemoryCategories())
    const edited = await update.execute({ ...input, id: added.id, name: 'Teak armchair', priceRM: 520, modelUrl: null })
    expect(edited).toMatchObject({ id: 'preset-1', name: 'Teak armchair', priceRM: 520, modelUrl: null })
    expect(edited.createdAt).toEqual(added.createdAt)
    await expect(update.execute({ ...input, id: added.id, dims: { w: -1, d: 1, h: 1 } })).rejects.toThrow(ValidationError)
    await expect(update.execute({ ...input, id: 'missing' })).rejects.toThrow(NotFoundError)
  })

  it('asks for a remark when the category is Other, and drops it for other categories', async () => {
    const add = new AddPreset(new MemoryCatalogue(), new MemoryCategories(), ids, clock)
    await expect(add.execute({ ...input, category: 'Other', remark: '  ' })).rejects.toThrow(/remark/i)
    await expect(add.execute({ ...input, category: 'Other', remark: null })).rejects.toThrow(/remark/i)
    expect(await add.execute({ ...input, category: 'Other', remark: ' Bean bag ' })).toMatchObject({ category: 'Other', remark: 'Bean bag' })
    expect(await add.execute({ ...input, remark: 'not kept' })).toMatchObject({ remark: null })
  })
})
