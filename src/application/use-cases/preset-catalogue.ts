import { newPreset, type NewPresetInput, type Preset } from '@/domain/furniture/preset'
import type { PresetCatalogue } from '../ports/preset-catalogue'
import type { Clock, IdGenerator } from '../ports/system'

export class ListPresets {
  constructor(private readonly catalogue: PresetCatalogue) {}

  execute(): Promise<Preset[]> {
    return this.catalogue.list()
  }
}

/** Administrators only: the route checks the admin session before calling this. */
export class AddPreset {
  constructor(
    private readonly catalogue: PresetCatalogue,
    private readonly ids: IdGenerator,
    private readonly clock: Clock,
  ) {}

  async execute(input: NewPresetInput): Promise<Preset> {
    const preset = newPreset({ ...input, id: this.ids.next(), now: this.clock.now() })
    await this.catalogue.add(preset)
    return preset
  }
}

/** Administrators only. */
export class RetirePreset {
  constructor(private readonly catalogue: PresetCatalogue) {}

  execute(input: { id: string }): Promise<void> {
    return this.catalogue.retire(input.id)
  }
}
