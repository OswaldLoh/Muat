import type { FurnitureLibrary } from '../ports/furniture-library'
import type { PresetProjectRepository, ProjectRepository } from '../ports/project-repository'
import type { Clock, IdGenerator } from '../ports/system'
import { assertValidPlan } from '@/domain/plan/plan-operations'
import { newProject, type Project, type ProjectKind } from '@/domain/project/project'
import { ValidationError } from '@/domain/shared/errors'
import type { Plan } from '@/domain/plan/plan'
import type { Furniture } from '@/domain/plan/plan'
import type { PresetCatalogue } from '../ports/preset-catalogue'

/** Lists the Suggested catalogue entries of one kind (rooms, houses). Not yet filtered by owner. */
export class ListPresetProjects {
  constructor(private readonly presets: PresetProjectRepository) {}

  execute(input: { kind: 'room' | 'house' }): Promise<Project[]> {
    return this.presets.list(input.kind)
  }
}

/** Dashboard "Suggested": a mix of preset rooms and houses, newest first. */
export class ListAllPresetProjects {
  constructor(private readonly presets: PresetProjectRepository) {}

  execute(): Promise<Project[]> {
    return this.presets.listAll()
  }
}

type SavePresetInput = {
  id?: string
  name: string
  kind: ProjectKind
  description: string | null
  plan: Plan
}

/**
 * Administrators only. Validates that every placed furniture reuses a catalogue preset (not an
 * ad-hoc user upload): preset rooms/houses are a public, curated surface, so a user-only model
 * disappearing from the library mustn't break them. The route is responsible for authorising.
 */
export class SavePresetProject {
  constructor(
    private readonly presets: PresetProjectRepository,
    private readonly catalogue: PresetCatalogue,
    private readonly ids: IdGenerator,
    private readonly clock: Clock,
  ) {}

  async execute(input: SavePresetInput): Promise<Project> {
    const plan = assertValidPlan(input.plan)
    await assertAllCataloguePresets(plan.furniture, this.catalogue)
    const now = this.clock.now()
    const base = newProject({ id: input.id ?? this.ids.next(), name: input.name, kind: input.kind, now })
    const project: Project = { ...base, plan, isPreset: true, description: input.description }
    await this.presets.save(project)
    return project
  }
}

/** Administrators only: soft-retires a preset so it drops out of Suggested; existing clones keep working. */
export class RetirePresetProject {
  constructor(private readonly presets: PresetProjectRepository) {}

  execute(input: { id: string }): Promise<void> {
    return this.presets.retire(input.id)
  }
}

/** Opens a preset as a fresh user project. The clone has its own id so autosaves don't touch the preset. */
export class ClonePresetProject {
  constructor(
    private readonly presets: PresetProjectRepository,
    private readonly projects: ProjectRepository,
    private readonly ids: IdGenerator,
    private readonly clock: Clock,
  ) {}

  async execute(input: { presetId: string }): Promise<Project> {
    const all = await this.presets.listAll()
    const source = all.find(p => p.id === input.presetId)
    if (!source) throw new ValidationError(`Preset ${input.presetId} not found`)
    const now = this.clock.now()
    const clone: Project = {
      ...newProject({ id: this.ids.next(), name: source.name, kind: source.kind, now }),
      plan: source.plan,
    }
    await this.projects.save(clone)
    return clone
  }
}

async function assertAllCataloguePresets(furniture: readonly Furniture[], catalogue: PresetCatalogue) {
  if (furniture.length === 0) return
  const presets = await catalogue.list()
  const presetIds = new Set(presets.map(p => p.id))
  for (const f of furniture) {
    const id = f.itemId || f.id
    if (!presetIds.has(id)) {
      throw new ValidationError(`"${f.name}" is not a catalogue preset; preset rooms/houses may only use catalogue furniture`)
    }
  }
}
