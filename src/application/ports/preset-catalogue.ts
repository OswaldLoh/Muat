import type { Preset } from '@/domain/furniture/preset'

export interface PresetCatalogue {
  /** Live presets (not retired), by category then name. */
  list(): Promise<Preset[]>
  add(preset: Preset): Promise<void>
  /** Replaces a live preset's details (not its id or creation date). Throws NotFoundError if unknown. */
  update(preset: Omit<Preset, 'createdAt'>): Promise<Preset>
  /** Hides a preset from the catalogue; rooms using it keep it. Throws NotFoundError if unknown. */
  retire(id: string): Promise<void>
}
