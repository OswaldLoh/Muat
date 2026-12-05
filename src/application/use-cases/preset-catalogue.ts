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

/** Administrators only. Rooms already using the preset show the new model and photo on their next load. */
export class UpdatePreset {
  constructor(private readonly catalogue: PresetCatalogue) {}

  async execute(input: NewPresetInput & { id: string }): Promise<Preset> {
    // Same rules as adding; the stored creation date is kept by the catalogue.
    const { id, name, category, dims, modelUrl, sourceImageUrl, sellerUrl, priceRM } = newPreset({ ...input, now: new Date() })
    return this.catalogue.update({ id, name, category, dims, modelUrl, sourceImageUrl, sellerUrl, priceRM })
  }
}

/** Administrators only. */
export class RetirePreset {
  constructor(private readonly catalogue: PresetCatalogue) {}

  execute(input: { id: string }): Promise<void> {
    return this.catalogue.retire(input.id)
  }
}
