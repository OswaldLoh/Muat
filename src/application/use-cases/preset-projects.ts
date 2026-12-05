import type { FurnitureLibrary } from '../ports/furniture-library'
import type { PresetProjectRepository, ProjectRepository } from '../ports/project-repository'
import type { Clock, IdGenerator } from '../ports/system'
import { assertValidPlan } from '@/domain/plan/plan-operations'
import { newProject, type Project, type ProjectKind } from '@/domain/project/project'
import { ValidationError } from '@/domain/shared/errors'
import type { Plan } from '@/domain/plan/plan'
import type { Furniture } from '@/domain/plan/plan'
import type { PresetCatalogue } from '../ports/preset-catalogue'
import type { Actor } from '@/domain/user/user'

/** Administrator list of one kind (rooms, houses), drafts included. */
export class ListPresetProjects {
  constructor(private readonly presets: PresetProjectRepository) {}

  execute(input: { kind: 'room' | 'house' }): Promise<Project[]> {
    return this.presets.list(input.kind)
  }
}

/** Dashboard "Suggested": published preset rooms and houses, newest first. Drafts are left out. */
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
  /** True when the administrator presses Save in the planner: the preset goes live in Suggested. */
  publish?: boolean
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
    // Only furniture new to this save is checked: items already saved in the preset stay allowed, so a
    // rename or small edit still works after a catalogue item was removed or the preset predates the rule.
    const stored = input.id ? (await this.presets.list(input.kind)).find(p => p.id === input.id) : undefined
    const kept = new Set((stored?.plan.furniture ?? []).map(furnitureKey))
    await assertAllCataloguePresets(plan.furniture.filter(f => !kept.has(furnitureKey(f))), this.catalogue)
    const now = this.clock.now()
    const base = newProject({ id: input.id ?? this.ids.next(), name: input.name, kind: input.kind, now })
    // publishedAt null leaves an already-published preset published (the store keeps the old value).
    const project: Project = { ...base, plan, isPreset: true, description: input.description, publishedAt: input.publish ? now : null }
    await this.presets.save(project)
    return project
  }
}

/** Administrators only: publish a draft to users' Suggested, or take a published preset back to draft. */
export class SetPresetPublished {
  constructor(
    private readonly presets: PresetProjectRepository,
    private readonly clock: Clock,
  ) {}

  execute(input: { id: string; published: boolean }): Promise<void> {
    return this.presets.setPublished(input.id, input.published ? this.clock.now() : null)
  }
}

/** Administrators only: deletes a preset. Users' clones are their own projects and stay. */
export class DeletePresetProject {
  constructor(private readonly presets: PresetProjectRepository) {}

  execute(input: { id: string }): Promise<void> {
    return this.presets.delete(input.id)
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

  async execute(input: { actor: Actor; presetId: string }): Promise<Project> {
    const all = await this.presets.listAll()
    const source = all.find(p => p.id === input.presetId)
    if (!source) throw new ValidationError(`Preset ${input.presetId} not found`)
    const now = this.clock.now()
    const clone: Project = {
      ...newProject({ id: this.ids.next(), name: source.name, kind: source.kind, now, ownerId: input.actor.id }),
      plan: source.plan,
    }
    await this.projects.save(clone)
    return clone
  }
}

const furnitureKey = (f: Furniture) => f.itemId || f.id

async function assertAllCataloguePresets(furniture: readonly Furniture[], catalogue: PresetCatalogue) {
  if (furniture.length === 0) return
  const presets = await catalogue.list()
  const presetIds = new Set(presets.map(p => p.id))
  for (const f of furniture) {
    if (!presetIds.has(furnitureKey(f))) {
      throw new ValidationError(`"${f.name}" is not a catalogue preset; preset rooms/houses may only use catalogue furniture`)
    }
  }
}
