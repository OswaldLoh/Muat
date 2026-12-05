import { describe, expect, it } from 'vitest'
import type { PresetCatalogue } from '../ports/preset-catalogue'
import type { PresetProjectRepository } from '../ports/project-repository'
import type { Preset } from '@/domain/furniture/preset'
import type { Furniture, Plan } from '@/domain/plan/plan'
import { emptyPlan } from '@/domain/plan/plan-operations'
import type { Project } from '@/domain/project/project'
import { ValidationError } from '@/domain/shared/errors'
import { SavePresetProject } from './preset-projects'

class MemoryPresets implements PresetProjectRepository {
  items: Project[] = []
  async list(kind: 'room' | 'house') {
    return this.items.filter(p => p.kind === kind)
  }
  async listAll() {
    return this.items
  }
  async save(project: Project) {
    this.items = [...this.items.filter(p => p.id !== project.id), project]
  }
  async setPublished() {}
  async delete() {}
}

const catalogue = (ids: string[]) => ({ list: async () => ids.map(id => ({ id }) as Preset) }) as unknown as PresetCatalogue

const item = (id: string, name: string, itemId: string | null = id): Furniture => ({
  id,
  name,
  dims: { w: 50, d: 40, h: 160 },
  position: { x: 100, y: 100 },
  elevation: 0,
  rotationDeg: 0,
  locked: false,
  modelUrl: null,
  generationJobId: null,
  sourceImageUrl: null,
  priceRM: null,
  sellerUrl: null,
  itemId,
})

const planWith = (...furniture: Furniture[]): Plan => ({ ...emptyPlan(), furniture })

function setup(catalogueIds: string[]) {
  const presets = new MemoryPresets()
  const save = new SavePresetProject(presets, catalogue(catalogueIds), { next: () => 'new-id' }, { now: () => new Date('2026-12-06T00:00:00Z') })
  return { presets, save }
}

describe('SavePresetProject', () => {
  it('rejects furniture that is not in the catalogue', async () => {
    const { save } = setup(['sofa'])
    await expect(save.execute({ name: 'House', kind: 'house', description: null, plan: planWith(item('m1', 'stand mirror', 'mirror')) })).rejects.toThrow(
      ValidationError,
    )
  })

  it('lets a preset be renamed when it already holds furniture no longer in the catalogue', async () => {
    const { presets, save } = setup(['sofa'])
    const plan = planWith(item('m1', 'stand mirror', 'mirror'), item('s1', 'sofa', 'sofa'))
    presets.items = [{ ...(await save.execute({ name: 'Old', kind: 'house', description: null, plan: planWith() })), plan }]
    const renamed = await save.execute({ id: presets.items[0].id, name: 'New name', kind: 'house', description: null, plan })
    expect(renamed.name).toBe('New name')
  })

  it('still rejects non-catalogue furniture newly added to an existing preset', async () => {
    const { presets, save } = setup(['sofa'])
    const saved = await save.execute({ name: 'House', kind: 'house', description: null, plan: planWith(item('s1', 'sofa', 'sofa')) })
    const plan = planWith(item('s1', 'sofa', 'sofa'), item('m1', 'stand mirror', 'mirror'))
    await expect(save.execute({ id: saved.id, name: 'House', kind: 'house', description: null, plan })).rejects.toThrow(/stand mirror/)
    expect(presets.items).toHaveLength(1)
  })
})
