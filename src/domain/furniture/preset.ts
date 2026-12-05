import type { Dimensions } from '../shared/dimensions'
import { ValidationError } from '../shared/errors'

/** Groups shown as filters in the catalogue. */
export const PRESET_CATEGORIES = ['Sofas & chairs', 'Tables', 'Beds', 'Storage', 'Lighting', 'Decor', 'Other'] as const
export type PresetCategory = (typeof PRESET_CATEGORIES)[number]

/**
 * A catalogue item added by an administrator. Every user can place it; placements reuse it (its
 * id becomes their itemId), so the 3D model is shared, not copied.
 */
export type Preset = Readonly<{
  id: string
  name: string
  category: PresetCategory
  dims: Dimensions
  modelUrl: string | null
  sourceImageUrl: string | null
  sellerUrl: string | null
  priceRM: number | null
  createdAt: Date
}>

export type NewPresetInput = Omit<Preset, 'id' | 'createdAt'>

export function newPreset(input: NewPresetInput & { id: string; now: Date }): Preset {
  const name = input.name.trim()
  if (name.length === 0 || name.length > 200) throw new ValidationError('Name must be 1–200 characters')
  if (!PRESET_CATEGORIES.includes(input.category)) throw new ValidationError(`Unknown category ${input.category}`)
  const { w, d, h } = input.dims
  if (![w, d, h].every(v => Number.isFinite(v) && v > 0 && v <= 2000)) throw new ValidationError('Width, depth and height must be between 0 and 2000 cm')
  if (input.priceRM !== null && !(input.priceRM >= 0)) throw new ValidationError('Price cannot be negative')
  return {
    id: input.id,
    name,
    category: input.category,
    dims: { w, d, h },
    modelUrl: input.modelUrl,
    sourceImageUrl: input.sourceImageUrl,
    sellerUrl: input.sellerUrl,
    priceRM: input.priceRM,
    createdAt: input.now,
  }
}
